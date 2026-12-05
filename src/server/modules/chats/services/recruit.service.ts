import type { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat, subagentsCallSchema } from '../../../../shared/schemas/chat.schema';
import type { Connection, Provider } from '../../../../shared/schemas/connection.schema';
import {
  autonomyOf,
  effortOf,
  retune,
  translate,
  type HarnessDescriptor,
} from '../../../../shared/schemas/harness.schema';
import type { OwnService } from '../../sandboxes/services/own.service';
import type { LinksRepository } from '../repositories/links.repository';
import type { CreateService } from './create.service';
import type { RuntimeService } from '../../connections/services/runtime.service';

type Part = z.infer<typeof subagentsCallSchema>['subagents'][number];

/** O subagente que recebe a parte: o chat dele e como ele roda. */
export interface Helper {
  readonly id: string;
  readonly runtime: Runtime;
}

/** O descritor de um harness registrado, ou o erro de um que a montagem não conhece. */
function harnessOf(
  harnesses: readonly HarnessDescriptor[],
  provider: Provider,
): Result<HarnessDescriptor, AppError> {
  const found = harnesses.find((harness) => harness.id === provider);
  return found
    ? ok(found)
    : fail({
        code: 'unknown-harness',
        message: `Nenhum provedor tem o id ${provider}: use um provedor da descrição.`,
      });
}

/**
 * Como o subagente roda: no harness de quem chama, com as mesmas permissões e outro modelo e esforço;
 * noutro harness, com as permissões equivalentes (tão livre quanto quem chama, nunca mais).
 */
function runtimeFor(
  caller: { readonly runtime: Runtime; readonly harness: HarnessDescriptor },
  harness: HarnessDescriptor,
  choice: { readonly model: string; readonly effort: NonNullable<Part['effort']> },
): Runtime {
  if (harness.id === caller.harness.id) return retune(harness, caller.runtime, choice);
  return translate(harness, { ...choice, autonomy: autonomyOf(caller.harness, caller.runtime) });
}

/**
 * Como o subagente roda: o modelo escolhido (um do catálogo do harness, ou o de quem chama), senão
 * o de quem chama no mesmo harness, senão o padrão do harness; o esforço, igual.
 */
function runtimeOf(
  caller: { readonly runtime: Runtime; readonly harness: HarnessDescriptor },
  harness: HarnessDescriptor,
  part: Part,
): Result<Runtime, AppError> {
  const same = harness.id === caller.runtime.provider;
  const model = part.model ?? (same ? caller.runtime.model : harness.defaultModel);
  const offered = harness.models.some((one) => one.id === model);
  if (!offered && !(same && model === caller.runtime.model))
    return fail({
      code: 'unknown-model',
      message: `O ${harness.label} não oferece o modelo ${model}: use um dos da descrição.`,
    });
  const effort = part.effort ?? (same ? effortOf(caller.harness, caller.runtime) : 'medium');
  return ok(runtimeFor(caller, harness, { model, effort }));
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
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(
    chat: Chat,
    part: Part,
    accounts: readonly Connection[],
  ): Promise<Result<Helper, AppError>> {
    const harness = harnessOf(this.runtimes.descriptors, part.provider ?? chat.runtime.provider);
    if (!harness.ok) return harness;
    const own = harnessOf(this.runtimes.descriptors, chat.runtime.provider);
    if (!own.ok) return own;
    const connection = this.accountOf(chat, harness.value, part.account, accounts);
    if (!connection.ok) return connection;
    const caller = { runtime: chat.runtime, harness: own.value };
    const runtime = runtimeOf(caller, harness.value, part);
    if (!runtime.ok) return runtime;
    const worktree = this.worktreeOf(chat);
    if (!worktree.ok) return worktree;
    const created = await this.create.execute({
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
    harness: HarnessDescriptor,
    chosen: string | undefined,
    accounts: readonly Connection[],
  ): Result<string, AppError> {
    const own = accounts.filter((account) => account.provider === harness.id);
    const first = own[0];
    if (first === undefined)
      return fail({
        code: 'no-account',
        message: `Nenhuma conta do ${harness.label} está conectada: use um provedor da descrição.`,
      });
    if (chosen !== undefined)
      return own.some((account) => account.id === chosen)
        ? ok(chosen)
        : fail({
            code: 'unknown-account',
            message: `A conta ${chosen} não é do ${harness.label}: use uma da descrição.`,
          });
    const linked = this.links.find(chat.id);
    const current = linked.ok ? linked.value : null;
    return ok(
      own.some((account) => account.id === current) && current !== null ? current : first.id,
    );
  }
}
