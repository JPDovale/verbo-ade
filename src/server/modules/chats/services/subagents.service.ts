import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  subagentsCallSchema,
  type AppTool,
  type Chat,
  type Launch,
  type Reply,
} from '../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { FollowService } from './follow.service';
import type { Helper, RecruitService } from './recruit.service';
import type { OfferService } from './offer.service';

type Part = z.infer<typeof subagentsCallSchema>['subagents'][number];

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
    private readonly offer: OfferService,
    private readonly recruit: RecruitService,
    private readonly transcripts: TranscriptsRepository,
    private readonly follow: FollowService,
  ) {}

  execute(chat: Chat, launch: Launch): Result<AppTool | null, AppError> {
    if (chat.subagent !== undefined) return ok(null);
    const offer = this.offer.execute(chat);
    if (!offer.ok) return offer;
    if (offer.value === null) return ok(null);
    const { accounts, description } = offer.value;
    return ok({
      name: 'run_subagents',
      description,
      input: subagentsCallSchema,
      start: async (given) => {
        const parsed = subagentsCallSchema.safeParse(given);
        if (!parsed.success) return `Entrada recusada: ${z.prettifyError(parsed.error)}`;
        const run = (part: Part) => this.run(chat, part, accounts, launch);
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
        ? await this.recruit.execute(chat, part, accounts)
        : this.continued(chat, part.conversation);
    if (!helper.ok) return `## ${part.label}\nNão começou: ${helper.error.message}`;
    const begun = await launch(helper.value.id, part.task);
    if (!begun.ok) return `## ${part.label}\nNão começou: ${begun.error.message}`;
    this.follow.execute(chat.id, helper.value.id);
    return told(part, helper.value, await begun.value);
  }

  /** Um subagente que esta conversa já chamou e não está arquivado. */
  private continued(chat: Chat, conversation: string): Result<Helper, AppError> {
    const known = this.transcripts.read(conversation);
    const ours = known.ok && known.value.subagent?.caller === chat.id;
    if (ours && known.value.archivedAt !== undefined)
      return fail({
        code: 'archived',
        message: `${conversation} é um subagente arquivado e não pode ser retomado: chame sem \`conversation\` para um novo.`,
      });
    if (ours) return ok({ id: conversation, runtime: known.value.runtime });
    return fail({
      code: 'wrong-conversation',
      message: `${conversation} não é um subagente que esta conversa chamou: chame sem \`conversation\` para um novo.`,
    });
  }
}
