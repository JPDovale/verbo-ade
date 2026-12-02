import type { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { DEFAULT_MODEL, MODELS, type Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat, subagentsCallSchema } from '../../../../shared/schemas/chat.schema';
import type { Connection, Provider } from '../../../../shared/schemas/connection.schema';
import type { OwnService } from '../../sandboxes/services/own.service';
import type { LinksRepository } from '../repositories/links.repository';
import type { CreateService } from './create.service';

type Part = z.infer<typeof subagentsCallSchema>['subagents'][number];
type Effort = NonNullable<Part['effort']>;
type ClaudeRuntime = Extract<Runtime, { provider: 'claude-code' }>;
type CodexRuntime = Extract<Runtime, { provider: 'codex' }>;

/** O subagente que recebe a parte: o chat dele e como ele roda. */
export interface Helper {
  readonly id: string;
  readonly runtime: Runtime;
}

const PROVIDERS: Readonly<Record<Provider, string>> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
};

/** O modelo de um provedor quando ninguém escolhe: o padrão do app, ou o primeiro do catálogo dele. */
function defaultModel(provider: Provider): string {
  if (provider === DEFAULT_MODEL.provider) return DEFAULT_MODEL.id;
  return MODELS.find((model) => model.provider === provider)?.id ?? '';
}

/** O esforço que a conversa usa, na escala comum aos dois provedores. */
function effortOf(runtime: Runtime): Effort {
  if (runtime.provider === 'claude-code') return runtime.effort;
  return runtime.reasoningEffort === 'minimal' ? 'low' : runtime.reasoningEffort;
}

/** As permissões de quem chama, no Codex: tão livre quanto ele, nunca mais. */
function codexFrom(caller: ClaudeRuntime, model: string, effort: Effort): CodexRuntime {
  const base = { provider: 'codex', model, reasoningEffort: effort } as const;
  const mode = caller.permissionMode;
  if (mode === 'bypassPermissions')
    return { ...base, approvalPolicy: 'never', sandbox: 'danger-full-access' };
  if (mode === 'plan') return { ...base, approvalPolicy: 'never', sandbox: 'read-only' };
  if (mode === 'dontAsk' || mode === 'auto')
    return { ...base, approvalPolicy: 'never', sandbox: 'workspace-write' };
  const approvalPolicy = mode === 'acceptEdits' ? 'on-request' : 'untrusted';
  return { ...base, approvalPolicy, sandbox: 'workspace-write' };
}

/** O modo de permissões do Claude Code equivalente às aprovações e à sandbox do Codex. */
function modeFrom(caller: CodexRuntime): ClaudeRuntime['permissionMode'] {
  if (caller.sandbox === 'read-only') return 'plan';
  if (caller.approvalPolicy !== 'never') return 'default';
  return caller.sandbox === 'danger-full-access' ? 'bypassPermissions' : 'acceptEdits';
}

/** As permissões de quem chama, no Claude Code: tão livre quanto ele, nunca mais. */
function claudeFrom(caller: CodexRuntime, model: string, effort: Effort): ClaudeRuntime {
  return {
    provider: 'claude-code',
    model,
    effort,
    permissionMode: modeFrom(caller),
    allowedTools: [],
    disallowedTools: [],
  };
}

/**
 * Como o subagente roda: no provedor de quem chama, com as mesmas permissões e outro modelo e
 * esforço; noutro provedor, com as permissões equivalentes.
 */
function runtimeFor(caller: Runtime, provider: Provider, model: string, effort: Effort): Runtime {
  if (caller.provider === 'claude-code')
    return provider === 'claude-code'
      ? { ...caller, model, effort }
      : codexFrom(caller, model, effort);
  return provider === 'codex'
    ? { ...caller, model, reasoningEffort: effort }
    : claudeFrom(caller, model, effort);
}

/**
 * Como o subagente roda: o modelo escolhido (um do catálogo do provedor, ou o de quem chama), senão
 * o de quem chama no mesmo provedor, senão o padrão do provedor; o esforço, igual.
 */
function runtimeOf(caller: Runtime, provider: Provider, part: Part): Result<Runtime, AppError> {
  const same = provider === caller.provider;
  const model = part.model ?? (same ? caller.model : defaultModel(provider));
  const offered = MODELS.some((one) => one.provider === provider && one.id === model);
  if (!offered && !(same && model === caller.model))
    return fail({
      code: 'unknown-model',
      message: `O ${PROVIDERS[provider]} não oferece o modelo ${model}: use um dos da descrição.`,
    });
  const effort = part.effort ?? (same ? effortOf(caller) : 'medium');
  return ok(runtimeFor(caller, provider, model, effort));
}

/**
 * Um subagente novo para uma parte do trabalho de uma conversa: o chat dele, anotado com quem o
 * chamou e o rótulo da parte, no provedor, no modelo, no esforço e na conta escolhidos (os de quem
 * chama, quando a parte não diz), com permissões equivalentes às de quem chama, na mesma pasta: o
 * projeto e a cópia de trabalho dela, ou a worktree que ela criou para iterar.
 */
export class RecruitService {
  constructor(
    private readonly links: LinksRepository,
    private readonly create: CreateService,
    private readonly own: OwnService,
  ) {}

  execute(chat: Chat, part: Part, accounts: readonly Connection[]): Result<Helper, AppError> {
    const provider = part.provider ?? chat.runtime.provider;
    const connection = this.accountOf(chat, provider, part.account, accounts);
    if (!connection.ok) return connection;
    const runtime = runtimeOf(chat.runtime, provider, part);
    if (!runtime.ok) return runtime;
    const worktree = this.worktreeOf(chat);
    if (!worktree.ok) return worktree;
    const created = this.create.execute({
      runtime: runtime.value,
      connection: connection.value,
      project: chat.project,
      worktree: worktree.value,
      subagent: { caller: chat.id, label: part.label },
    });
    return created.ok ? ok({ id: created.value.id, runtime: runtime.value }) : created;
  }

  /** A cópia em que quem chama trabalha: a dele, ou a worktree que ele criou para iterar. */
  private worktreeOf(chat: Chat): Result<Chat['worktree'], AppError> {
    if (chat.worktree !== undefined) return ok(chat.worktree);
    const created = this.own.execute(chat.id);
    if (!created.ok) return created;
    return ok(created.value ?? undefined);
  }

  /**
   * A conta do subagente: a escolhida, se é do provedor; senão a de quem chama, no mesmo provedor;
   * senão a primeira do provedor.
   */
  private accountOf(
    chat: Chat,
    provider: Provider,
    chosen: string | undefined,
    accounts: readonly Connection[],
  ): Result<string, AppError> {
    const own = accounts.filter((account) => account.provider === provider);
    const first = own[0];
    if (first === undefined)
      return fail({
        code: 'no-account',
        message: `Nenhuma conta do ${PROVIDERS[provider]} está conectada: use um provedor da descrição.`,
      });
    if (chosen !== undefined)
      return own.some((account) => account.id === chosen)
        ? ok(chosen)
        : fail({
            code: 'unknown-account',
            message: `A conta ${chosen} não é do ${PROVIDERS[provider]}: use uma da descrição.`,
          });
    const linked = this.links.find(chat.id);
    const current = linked.ok ? linked.value : null;
    return ok(
      own.some((account) => account.id === current) && current !== null ? current : first.id,
    );
  }
}
