import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { MODELS } from '../../../../shared/schemas/agent.schema';
import {
  MAX_SUBAGENTS,
  subagentsCallSchema,
  type AppTool,
  type Chat,
  type Launch,
  type Reply,
} from '../../../../shared/schemas/chat.schema';
import type { Connection, Provider } from '../../../../shared/schemas/connection.schema';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { Helper, RecruitService } from './recruit.service';

type Part = z.infer<typeof subagentsCallSchema>['subagents'][number];

const PROVIDERS: Readonly<Record<Provider, string>> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
};

/** Um provedor com conta, numa linha: as contas e os modelos. */
function describeProvider(provider: Provider, accounts: readonly Connection[]): string {
  const own = accounts
    .filter((account) => account.provider === provider)
    .map((account) => `\`${account.id}\` (${account.label})`);
  const models = MODELS.filter((model) => model.provider === provider)
    .map((model) => `\`${model.id}\` (${model.name})`)
    .join(', ');
  return `- \`${provider}\` (${PROVIDERS[provider]}): contas ${own.join(', ')}; modelos ${models}.`;
}

/** O que a ferramenta diz ao modelo: o que ela faz, quando usar e com que provedores e modelos. */
function describe(chat: Chat, accounts: readonly Connection[]): string {
  const providers = (['claude-code', 'codex'] as const).filter((provider) =>
    accounts.some((account) => account.provider === provider),
  );
  return [
    'Passa partes do seu trabalho a subagentes e espera todos terminarem: cada um trabalha numa conversa própria, com o contexto limpo, na mesma pasta que você, e o que ele responde volta aqui para você continuar. Use para dividir um trabalho grande em partes independentes, para investigar várias frentes ao mesmo tempo ou para ter a opinião de outro modelo.',
    `Até ${String(MAX_SUBAGENTS)} por chamada, rodando ao mesmo tempo: não dê os mesmos arquivos a dois deles, e não deixe vários rodarem comandos pesados ao mesmo tempo (suítes inteiras de testes, containers, builds), porque a máquina é dividida. Um subagente não chama outros nem delega.`,
    'Eles não veem esta conversa: escreva cada tarefa completa, com os caminhos, o que já foi decidido e o que ele deve devolver. Para mandar mais uma mensagem a um subagente, passe em `conversation` o id que a chamada devolveu.',
    'Esta é a forma de usar subagentes no Verbo ADE: os subagentes próprios do provedor (como a ferramenta Agent do Claude Code) ficam desligados fora das salas, porque somem quando o seu turno termina.',
    `Provedores com conta conectada:\n${providers.map((provider) => describeProvider(provider, accounts)).join('\n')}`,
    `Esta conversa roda no \`${chat.runtime.provider}\`, com \`${chat.runtime.model}\`: sem \`provider\`, o subagente usa o mesmo provedor, modelo, esforço e conta.`,
  ].join('\n\n');
}

/** O que volta ao modelo de um subagente: a resposta dele ou o que deu errado. */
function told(part: Part, helper: Helper, reply: Result<Reply, AppError>): string {
  const head = `## ${part.label} (conversation: ${helper.id}; ${helper.runtime.provider}, ${helper.runtime.model})`;
  if (!reply.ok) return `${head}\nNão respondeu: ${reply.error.message}`;
  const text = reply.value.text.trim();
  if (reply.value.interrupted) return `${head}\nFoi interrompido${text === '' ? '.' : `: ${text}`}`;
  if (!reply.value.ok) return `${head}\nTerminou com erro${text === '' ? '.' : `: ${text}`}`;
  return `${head}\n${text === '' ? 'Terminou sem responder nada.' : text}`;
}

/**
 * A ferramenta `run_subagents`: a conversa passa partes do trabalho dela a subagentes e espera a
 * resposta de todos. Cada subagente é um chat do Verbo ADE (anotado com quem o chamou), que roda no
 * servidor como qualquer outro: no provedor e no modelo que a conversa escolhe, entre as contas
 * conectadas, na mesma pasta dela (a cópia de trabalho dela, se há uma) e com permissões
 * equivalentes às dela. Por rodar no servidor, ele não depende do turno de quem chama continuar
 * aberto no provedor; e para junto quando esse turno é interrompido. Um subagente não ganha a
 * ferramenta.
 */
export class SubagentsService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly recruit: RecruitService,
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
  ) {}

  execute(chat: Chat, launch: Launch): Result<AppTool | null, AppError> {
    if (chat.subagent !== undefined) return ok(null);
    const accounts = this.registry.list();
    if (!accounts.ok) return accounts;
    if (accounts.value.length === 0) return ok(null);
    return ok({
      name: 'run_subagents',
      description: describe(chat, accounts.value),
      input: subagentsCallSchema,
      start: async (given) => {
        const parsed = subagentsCallSchema.safeParse(given);
        if (!parsed.success) return `Entrada recusada: ${z.prettifyError(parsed.error)}`;
        const run = (part: Part) => this.run(chat, part, accounts.value, launch);
        const replies = await Promise.all(parsed.data.subagents.map(run));
        return replies.join('\n\n');
      },
    });
  }

  /** Uma parte: o subagente recebe a tarefa, e o que ele responde volta. */
  private async run(
    chat: Chat,
    part: Part,
    accounts: readonly Connection[],
    launch: Launch,
  ): Promise<string> {
    const helper =
      part.conversation === undefined
        ? this.recruit.execute(chat, part, accounts)
        : this.continued(chat, part.conversation);
    if (!helper.ok) return `## ${part.label}\nNão começou: ${helper.error.message}`;
    const begun = launch(helper.value.id, part.task);
    if (!begun.ok) return `## ${part.label}\nNão começou: ${begun.error.message}`;
    this.turns.follow(chat.id, helper.value.id);
    return told(part, helper.value, await begun.value);
  }

  /** Um subagente que esta conversa já chamou. */
  private continued(chat: Chat, conversation: string): Result<Helper, AppError> {
    const known = this.transcripts.read(conversation);
    if (known.ok && known.value.subagent?.caller === chat.id)
      return ok({ id: conversation, runtime: known.value.runtime });
    return fail({
      code: 'wrong-conversation',
      message: `${conversation} não é um subagente que esta conversa chamou: chame sem \`conversation\` para um novo.`,
    });
  }
}
