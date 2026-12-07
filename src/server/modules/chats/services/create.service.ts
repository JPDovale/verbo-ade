import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { LineupService, Opening } from './lineup.service';

/**
 * Com quem o chat conversa, quem delegou (numa tarefa) ou chamou (um subagente), a cópia em que ele
 * trabalha e o pull request que ele revisa.
 */
function talkOf(
  opening: Opening,
): Pick<Chat, 'subject' | 'parent' | 'subagent' | 'worktree' | 'review'> {
  const copy = opening.worktree === undefined ? {} : { worktree: opening.worktree };
  if (!('subject' in opening))
    return opening.subagent === undefined ? copy : { subagent: opening.subagent, ...copy };
  const { subject, parent, review } = opening;
  const reviewing = review === undefined ? {} : { review };
  return { subject, ...(parent === undefined ? {} : { parent }), ...copy, ...reviewing };
}

/**
 * Um chat novo: a pasta `chats/<data>-<sufixo>/` com o `chat.md` (o runtime; o título vem da
 * primeira mensagem) e a ligação com a conta, do mesmo provedor, na pasta privada. Com um agente ou
 * uma sala, o chat guarda com quem conversa e roda como o agente (numa sala, o líder), na conta dele;
 * numa tarefa delegada, guarda também o chat que delegou. Num projeto, guarda a raiz dele: o chat
 * trabalha ali, ou na cópia dele (a da tarefa, ou a worktree que a pessoa escolheu).
 */
export class CreateService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly clock: ClockProvider,
    private readonly lineups: LineupService,
  ) {}

  async execute(opening: Opening): Promise<Result<Chat, AppError>> {
    const lineup = await this.lineups.execute(opening);
    if (!lineup.ok) return lineup;
    const now = this.clock.now();
    if (!now.ok) return now;
    const token = this.clock.token();
    if (!token.ok) return token;
    const chat: Chat = {
      id: `${now.value.slice(0, 10)}-${token.value}`,
      title: '',
      runtime: lineup.value.runtime,
      createdAt: now.value,
      ...talkOf(opening),
      ...(opening.project === undefined ? {} : { project: opening.project }),
    };
    const saved = this.transcripts.save(chat);
    if (!saved.ok) return saved;
    const linked = this.links.link(chat.id, lineup.value.connection);
    return linked.ok ? ok(chat) : linked;
  }
}
