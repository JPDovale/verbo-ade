import { useCallback, useEffect, useState } from 'react';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { Answer, Chat, Pending } from '../../../../../shared/schemas/chat.schema';
import type { Activity } from './use-activity.hook';
import { useFamily } from './use-family.hook';

type History = OutputOf<typeof chatsContract.history>;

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

/** De quanto em quanto tempo o histórico de quem está respondendo é relido. */
const POLL_MS = 300;

/** O primeiro pedido esperando a pessoa entre os históricos. */
function askingOf(histories: readonly History[]): Thread['asking'] {
  const waiting = histories.find((history) => history.pending !== null);
  return waiting?.pending ? { chat: waiting.chat, pending: waiting.pending } : null;
}

/**
 * Os históricos das conversas delegadas a partir do chat aberto (e das dos subagentes, que só contam
 * para saber se trabalham ou esperam a pessoa): lidos quando entram, relidos
 * quando a atividade dos chats muda e, enquanto um responde, a cada `poll` milissegundos. Vistos
 * aqui, eles deixam de ser não lidos.
 */
export function useThread(
  opened: string | undefined,
  chats: readonly Chat[],
  activity: Activity,
  {
    poll = POLL_MS,
    watching = true,
  }: {
    /** De quanto em quanto tempo uma conversa que trabalha é relida. */
    readonly poll?: number;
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
  const [loaded, setLoaded] = useState<ReadonlyMap<string, History>>(new Map());
  const load = useCallback(
    (id: string) =>
      window.verbo.chats.history({ id }).then((result) => {
        if (result.ok) setLoaded((current) => new Map(current).set(id, result.value));
      }),
    [],
  );
  useEffect(() => {
    for (const id of key.split(' ').filter(Boolean)) {
      void load(id);
      if (watching && activity.unread.includes(id)) void window.verbo.chats.seen({ id });
    }
  }, [key, activity, load, watching]);
  const historiesOf = (list: readonly Chat[]): History[] =>
    list.flatMap((chat) => {
      const history = loaded.get(chat.id);
      return history ? [history] : [];
    });
  const histories = historiesOf(members);
  const everyone = historiesOf(lineage);
  const caller = asker === undefined ? undefined : loaded.get(asker);
  const running = [...everyone, ...(caller ? [caller] : [])]
    .filter((history) => history.running)
    .map((history) => history.chat.id)
    .join(' ');
  useEffect(() => {
    if (running === '') return;
    const timer = setInterval(() => {
      for (const id of running.split(' ')) void load(id);
    }, poll);
    return () => clearInterval(timer);
  }, [running, poll, load]);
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
