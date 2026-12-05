import type { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { PullsService } from '../../metrics/services/pulls.service';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Activity, TurnsRepository } from '../repositories/turns.repository';

type Statuses = OutputOf<typeof chatsContract.statuses>;
type Entry = Statuses['chats'][number];
type LinkedPullsService = Pick<PullsService, 'execute'>;

/** Com quem o chat fica: quem chamou o subagente, ou o agente que delegou a tarefa. */
function upOf(
  chat: Chat,
  leaders: ReadonlySet<string>,
  present: ReadonlySet<string>,
): string | undefined {
  const caller = chat.subagent?.caller;
  if (caller !== undefined) return present.has(caller) ? caller : undefined;
  return chat.parent !== undefined && leaders.has(chat.parent) ? chat.parent : undefined;
}

/**
 * Os chats que trabalham para cada um, em qualquer nível: os subagentes ficam com quem os chamou, e
 * os delegados com o agente que delegou (o chat livre, sem agente, não junta os agentes que chama).
 */
function membersOf(chats: readonly Chat[]): (id: string) => Chat[] {
  const leaders = new Set(chats.flatMap((chat) => (chat.subject ? [chat.id] : [])));
  const present = new Set(chats.map((chat) => chat.id));
  const children = new Map<string, Chat[]>();
  for (const chat of chats) {
    const up = upOf(chat, leaders, present);
    if (up !== undefined) children.set(up, [...(children.get(up) ?? []), chat]);
  }
  return (id) => {
    const seen = new Set([id]);
    const members: Chat[] = [];
    const queue = [id];
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      for (const child of children.get(next) ?? []) {
        if (seen.has(child.id)) continue;
        seen.add(child.id);
        members.push(child);
        queue.push(child.id);
      }
    }
    return members;
  };
}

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
    private readonly pulls: LinkedPullsService,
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
    const members = membersOf(chats);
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
