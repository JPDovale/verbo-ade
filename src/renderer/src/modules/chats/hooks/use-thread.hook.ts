import { useEffect, useMemo } from 'react';
import type { Answer, Chat, Pending } from '../../../../../shared/schemas/chat.schema';
import type { Activity } from './use-activity.hook';
import { useFamily } from './use-family.hook';
import { useHistories, type History } from './use-histories.hook';

/** As outras conversas que aparecem junto do chat aberto: as dos agentes que trabalham para ele. */
export interface Thread {
  /** Os chats delegados a partir do aberto (vazio: ele conversa sozinho). */
  readonly members: readonly Chat[];
  /**
   * Os subagentes do aberto e dos delegados: rodam à parte, cada um no próprio chat, e não entram na
   * conversa (ela os mostra como processos).
   */
  readonly helpers: readonly Chat[];
  /** O histórico de cada delegado, na ordem deles (os que já chegaram). */
  readonly histories: readonly History[];
  /** A conversa que pediu a tarefa ao chat aberto (nenhuma: ele é da pessoa, ou ela sumiu). */
  readonly caller: History | undefined;
  /** Algum dos delegados (ou dos subagentes) está respondendo. */
  readonly busy: boolean;
  /** O primeiro pedido que um deles (ou um subagente) espera a pessoa responder (nenhum). */
  readonly asking: { readonly chat: Chat; readonly pending: Pending } | null;
  /** Responde o pedido de um deles. */
  readonly answer: (chat: string, ask: string, answer: Answer) => Promise<void>;
  /** Interrompe o turno de um deles. */
  readonly stop: (chat: string) => Promise<void>;
}

/** O primeiro pedido esperando a pessoa entre os históricos. */
function askingOf(histories: readonly History[]): Thread['asking'] {
  const waiting = histories.find((history) => history.pending !== null);
  return waiting?.pending ? { chat: waiting.chat, pending: waiting.pending } : null;
}

/**
 * Os históricos das conversas delegadas a partir do chat aberto (e das dos subagentes, que só contam
 * para saber se trabalham ou esperam a pessoa): lidos quando entram e relidos a cada evento que o
 * servidor grava neles (os mesmos históricos que a conversa aberta mostra). Vistos aqui, eles deixam
 * de ser não lidos.
 */
export function useThread(
  opened: string | undefined,
  chats: readonly Chat[],
  activity: Activity,
  {
    watching = true,
  }: {
    /** Se a pessoa está vendo a conversa (a aba à mostra, o app em foco): só assim ela conta como lida. */
    readonly watching?: boolean;
  } = {},
): Thread {
  const family = useFamily(chats);
  const lineage = opened === undefined ? [] : family.membersOf(opened);
  const members = lineage.filter((chat) => chat.subagent === undefined);
  const helpers = lineage.filter((chat) => chat.subagent !== undefined);
  const parent = chats.find((chat) => chat.id === opened)?.parent;
  const asker = chats.find((chat) => chat.id === parent)?.id;
  const key = [...lineage.map((chat) => chat.id), ...(asker ? [asker] : [])].join(' ');
  const ids = useMemo(() => key.split(' ').filter(Boolean), [key]);
  const { loaded, reload: load } = useHistories(ids);
  useEffect(() => {
    for (const id of ids)
      if (watching && activity.unread.includes(id)) void window.verbo.chats.seen({ id });
  }, [ids, activity, watching]);
  const historyOf = (id: string): History | undefined => {
    const read = loaded.get(id);
    return read?.status === 'ready' ? read.history : undefined;
  };
  const historiesOf = (list: readonly Chat[]): History[] =>
    list.flatMap((chat) => {
      const history = historyOf(chat.id);
      return history ? [history] : [];
    });
  const histories = historiesOf(members);
  const everyone = historiesOf(lineage);
  const caller = asker === undefined ? undefined : historyOf(asker);
  return {
    members,
    helpers,
    histories,
    caller,
    busy: everyone.some((history) => history.running),
    asking: askingOf(everyone),
    answer: async (chat, ask, answer) => {
      await window.verbo.chats.answer({ id: chat, ask, answer });
      await load(chat);
    },
    stop: async (chat) => {
      await window.verbo.chats.stop({ id: chat });
      await load(chat);
    },
  };
}
