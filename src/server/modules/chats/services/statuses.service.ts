import type { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { familyOf } from '../../../../shared/kernel/family';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { PullsPort } from '../../metrics/public.port';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Activity, TurnsRepository } from '../repositories/turns.repository';

type Statuses = OutputOf<typeof chatsContract.statuses>;
type Entry = Statuses['chats'][number];
/** O estado da conversa, do que mais pede a pessoa ao que menos. */
function statusOf(chat: Chat, ids: readonly string[], activity: Activity): Entry['status'] {
  const any = (list: readonly string[]): boolean => ids.some((id) => list.includes(id));
  if (any(activity.approving)) return 'approval';
  if (any(activity.asking)) return 'question';
  if (any(activity.working)) return 'working';
  if (chat.abandonedAt !== undefined) return 'abandoned';
  if (chat.concludedAt !== undefined) return 'concluded';
  if (any(activity.unread)) return 'unread';
  return 'read';
}

/** Por que não dá para arquivar: trabalhando ou esperando a pessoa vem antes do PR aberto. */
function blockedOf(busy: boolean, pulled: boolean): Entry['blocked'] {
  if (busy) return 'busy';
  return pulled ? 'open-pull' : null;
}

/** A última mensagem da conversa ou de quem trabalha para ela (sem nenhuma, quando nasceu). */
function lastOf(family: readonly Chat[]): string {
  return (
    family
      .map((one) => one.lastAt ?? one.createdAt)
      .toSorted()
      .at(-1) ?? ''
  );
}

/**
 * O estado de cada conversa com os chats que trabalham para ela, pelo que eles fazem agora: o mesmo
 * na barra e na aba do chat. Não se arquiva enquanto ela ou alguém dela trabalha ou espera a pessoa,
 * nem com um PR aberto, ainda sem merge.
 */
export class StatusesService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly pulls: PullsPort,
  ) {}

  execute(): Result<Statuses, AppError> {
    const listed = this.transcripts.list();
    if (!listed.ok) return listed;
    const linked = this.pulls.execute();
    if (!linked.ok) return linked;
    const open = new Set(
      linked.value.pulls.filter((pull) => pull.verdict === 'open').map((pull) => pull.chat),
    );
    const activity = this.turns.activity();
    const chats = listed.value.chats;
    const { membersOf: members } = familyOf(chats);
    return ok({
      chats: chats.map((chat) => {
        const family = [chat, ...members(chat.id)];
        const ids = family.map((one) => one.id);
        const busy = ids.some(
          (id) => activity.working.includes(id) || activity.asking.includes(id),
        );
        const pulled = ids.some((id) => open.has(id));
        return {
          id: chat.id,
          status: statusOf(chat, ids, activity),
          busy,
          blocked: blockedOf(busy, pulled),
          lastAt: lastOf(family),
        };
      }),
    });
  }
}
