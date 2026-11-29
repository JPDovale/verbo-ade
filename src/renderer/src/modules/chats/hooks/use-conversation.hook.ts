import { useCallback, useEffect, useState } from 'react';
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

/**
 * O chat aberto (`id`): o histórico, lido ao abrir e relido a cada `poll` milissegundos enquanto um
 * turno roda, para que cada evento gravado apareça; mandar uma mensagem, responder o pedido do turno
 * e interrompê-lo. Aberto e parado, o chat conta como visto (deixa de ser não lido).
 */
export function useConversation(
  id: string | undefined,
  poll = POLL_MS,
  /** Se outro pôs o chat para trabalhar (ele é relido quando isso muda). */
  busy = false,
): Conversation {
  const [loaded, setLoaded] = useState<{ readonly id: string; readonly state: Loaded }>();
  const [sending, setSending] = useState(false);
  const load = useCallback(
    (target: string) =>
      window.verbo.chats.history({ id: target }).then((result) =>
        setLoaded({
          id: target,
          state: result.ok
            ? { status: 'ready', history: result.value }
            : { status: 'failed', error: result.error },
        }),
      ),
    [],
  );
  useEffect(() => {
    if (id !== undefined) void load(id);
  }, [id, load]);
  useEffect(() => {
    if (id !== undefined && busy) void load(id);
  }, [id, busy, load]);
  const state = stateOf(id, loaded);
  const running = sending || (state.status === 'ready' && state.history.running);
  const idle = state.status === 'ready' && !state.history.running;
  useEffect(() => {
    if (id !== undefined && idle) void window.verbo.chats.seen({ id });
  }, [id, idle]);
  useEffect(() => {
    if (id === undefined || !running) return;
    const timer = setInterval(() => void load(id), poll);
    return () => clearInterval(timer);
  }, [id, running, poll, load]);
  return {
    state,
    running,
    send: async (message, target = id, change) => {
      if (target === undefined) return { code: 'no-chat', message: 'Nenhum chat aberto.' };
      setSending(true);
      const sent = await window.verbo.chats.send({
        id: target,
        text: message.text,
        images: [...message.images],
        ...change,
      });
      setSending(false);
      await load(target);
      return sent.ok ? undefined : sent.error;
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
