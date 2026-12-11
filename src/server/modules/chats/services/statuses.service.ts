import type { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { familyOf } from '../../../../shared/kernel/family';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Activity, TurnsRepository } from '../repositories/turns.repository';

type Statuses = OutputOf<typeof chatsContract.statuses>;
type Entry = Statuses['chats'][number];
/**
 * O estado da conversa, do que mais pede a pessoa ao que menos: a aprovação, a pergunta e o trabalho
 * de qualquer um da família (`ids`) sobem para ela; o turno terminado e não visto só conta quando é o
 * dela (`self`) e ela é a raiz (o orquestrador, o chat ou o agente avulso), nunca o de quem trabalha
 * para alguém.
 */
function statusOf(
  ids: readonly string[],
  root: boolean,
  self: string,
  activity: Activity,
): Entry['status'] {
  const any = (list: readonly string[]): boolean => ids.some((id) => list.includes(id));
  if (any(activity.approving)) return 'approval';
  if (any(activity.asking)) return 'question';
  if (any(activity.working)) return 'working';
  if (root && activity.unread.includes(self)) return 'unread';
  return 'read';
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
 * na barra e na aba do chat. Não lido só da raiz: o fim do turno de um delegado ou de um subagente não
 * marca nada (nem nele nem em quem ele trabalha para), só o fim do turno do orquestrador. Não se
 * arquiva enquanto ela ou alguém dela trabalha ou espera a pessoa.
 */
export class StatusesService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
  ) {}

  execute(): Result<Statuses, AppError> {
    const listed = this.transcripts.list();
    if (!listed.ok) return listed;
    const activity = this.turns.activity();
    const chats = listed.value.chats;
    const { roots, membersOf: members } = familyOf(chats);
    const heads = new Set(roots.map((one) => one.id));
    return ok({
      chats: chats.map((chat) => {
        const family = [chat, ...members(chat.id)];
        const ids = family.map((one) => one.id);
        const busy = ids.some(
          (id) => activity.working.includes(id) || activity.asking.includes(id),
        );
        return {
          id: chat.id,
          status: statusOf(ids, heads.has(chat.id), chat.id, activity),
          busy,
          blocked: busy ? 'busy' : null,
          lastAt: lastOf(family),
        };
      }),
    });
  }
}
