import { useCallback, useEffect, useRef, useState } from 'react';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Answer, ImageInput } from '../../../../../shared/schemas/chat.schema';

/** O chat aberto como o processo principal o devolve: o chat, os eventos, a conta e se está rodando. */
type History = OutputOf<typeof chatsContract.history>;

/** O que a leitura do histórico deu. */
type Loaded =
  | { readonly status: 'ready'; readonly history: History }
  | { readonly status: 'failed'; readonly error: AppError };

type ConversationState = { readonly status: 'idle' } | { readonly status: 'loading' } | Loaded;

/** O que a pessoa manda: o texto e as imagens anexadas. */
export interface Message {
  readonly text: string;
  readonly images: readonly ImageInput[];
}

/** Como o chat passa a rodar a partir da mensagem: o runtime e a conta (do provedor dele). */
export interface Change {
  readonly runtime: Runtime;
  readonly connection: string;
}

export interface Conversation {
  readonly state: ConversationState;
  /** Há um turno rodando (mandado daqui ou ainda rodando no processo principal). */
  readonly running: boolean;
  /**
   * Manda a mensagem ao chat (por padrão, o aberto) e espera o turno: o erro, se não deu. Com uma
   * troca, o chat passa a rodar assim a partir desta mensagem.
   */
  readonly send: (
    message: Message,
    target?: string,
    change?: Change,
  ) => Promise<AppError | undefined>;
  /** Interrompe o turno do chat aberto. */
  readonly stop: () => Promise<void>;
  /** Responde o pedido que o turno do chat aberto fez (uma permissão, perguntas). */
  readonly answer: (ask: string, answer: Answer) => Promise<void>;
}

/** De quanto em quanto tempo o histórico é relido enquanto um turno roda (o texto chegando aparece assim). */
const POLL_MS = 150;

/** O estado do chat aberto: nenhum, o que foi lido para ele, ou ainda lendo (o lido é de outro chat). */
function stateOf(
  id: string | undefined,
  loaded: { readonly id: string; readonly state: Loaded } | undefined,
): ConversationState {
  if (id === undefined) return { status: 'idle' };
  return loaded?.id === id ? loaded.state : { status: 'loading' };
}

/** Quantos turnos o histórico já terminou. */
function endsOf(history: History): number {
  return history.events.filter((event) => event.type === 'end').length;
}

/**
 * Se a mensagem mandada daqui ainda segura o chat: até a resposta do `send` chegar, a não ser que o
 * histórico já mostre o turno dela terminado (mais um fim, nada rodando). Assim, uma resposta que
 * se perde no caminho não deixa o chat preso em "trabalhando".
 */
function holding(
  sending: ReadonlyMap<string, number | undefined>,
  id: string,
  state: ConversationState,
): boolean {
  if (!sending.has(id)) return false;
  const before = sending.get(id);
  if (before === undefined || state.status !== 'ready') return true;
  const { history } = state;
  return history.running || endsOf(history) <= before;
}

/**
 * O último histórico lido e como ler o de um chat. Uma leitura mais velha que chega depois da mais
 * nova não a desfaz (com o turno lento, as releituras se cruzam no caminho).
 */
function useHistory(): {
  readonly loaded: { readonly id: string; readonly state: Loaded } | undefined;
  readonly load: (target: string) => Promise<void>;
} {
  const [loaded, setLoaded] = useState<{ readonly id: string; readonly state: Loaded }>();
  const asked = useRef(0);
  const applied = useRef(new Map<string, number>());
  const load = useCallback((target: string) => {
    asked.current += 1;
    const order = asked.current;
    return window.verbo.chats.history({ id: target }).then((result) => {
      if ((applied.current.get(target) ?? 0) > order) return;
      applied.current.set(target, order);
      setLoaded({
        id: target,
        state: result.ok
          ? { status: 'ready', history: result.value }
          : { status: 'failed', error: result.error },
      });
    });
  }, []);
  return { loaded, load };
}

/**
 * O chat aberto (`id`): o histórico, lido ao abrir e relido a cada `poll` milissegundos enquanto um
 * turno roda, para que cada evento gravado apareça; mandar uma mensagem, responder o pedido do turno
 * e interrompê-lo. Aberto e parado, o chat conta como visto (deixa de ser não lido). O envio vale só
 * para o chat a que a mensagem foi: a janela que passa a mostrar outro chat não o herda.
 */
export function useConversation(
  id: string | undefined,
  poll = POLL_MS,
  /** Se outro pôs o chat para trabalhar (ele é relido quando isso muda, nos dois sentidos). */
  busy = false,
  /** Se a pessoa está vendo o chat (a aba dele à mostra, o app em foco): só assim ele conta como lido. */
  watching = true,
): Conversation {
  const { loaded, load } = useHistory();
  /** Os chats com uma mensagem mandada daqui esperando o turno, e quantos fins eles tinham antes. */
  const [sending, setSending] = useState<ReadonlyMap<string, number | undefined>>(new Map());
  useEffect(() => {
    if (id !== undefined) void load(id);
  }, [id, load]);
  const before = useRef(busy);
  useEffect(() => {
    if (before.current === busy) return;
    before.current = busy;
    if (id !== undefined) void load(id);
  }, [id, busy, load]);
  const state = stateOf(id, loaded);
  const remote = state.status === 'ready' && state.history.running;
  const running = remote || (id !== undefined && holding(sending, id, state));
  const idle = state.status === 'ready' && !running;
  useEffect(() => {
    if (id !== undefined && idle && watching) void window.verbo.chats.seen({ id });
  }, [id, idle, watching]);
  useEffect(() => {
    if (id === undefined || !running) return;
    const timer = setInterval(() => void load(id), poll);
    return () => clearInterval(timer);
  }, [id, running, poll, load]);
  const release = (target: string): void =>
    setSending((current) => {
      const next = new Map(current);
      next.delete(target);
      return next;
    });
  return {
    state,
    running,
    send: async (message, target = id, change) => {
      if (target === undefined) return { code: 'no-chat', message: 'Nenhum chat aberto.' };
      const ends =
        loaded?.id === target && loaded.state.status === 'ready'
          ? endsOf(loaded.state.history)
          : undefined;
      setSending((current) => new Map(current).set(target, ends));
      try {
        const sent = await window.verbo.chats.send({
          id: target,
          text: message.text,
          images: [...message.images],
          ...change,
        });
        return sent.ok ? undefined : sent.error;
      } finally {
        release(target);
        await load(target);
      }
    },
    stop: async () => {
      if (id !== undefined) await window.verbo.chats.stop({ id });
    },
    answer: async (ask, answer) => {
      if (id === undefined) return;
      await window.verbo.chats.answer({ id, ask, answer });
      await load(id);
    },
  };
}
