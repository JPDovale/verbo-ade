import { useCallback, useEffect, useState } from 'react';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ImageInput } from '../../../../../shared/schemas/chat.schema';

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

export interface Conversation {
  readonly state: ConversationState;
  /** Há um turno rodando (mandado daqui ou ainda rodando no processo principal). */
  readonly running: boolean;
  /** Manda a mensagem ao chat (por padrão, o aberto) e espera o turno: o erro, se não deu. */
  readonly send: (message: Message, target?: string) => Promise<AppError | undefined>;
  /** Interrompe o turno do chat aberto. */
  readonly stop: () => Promise<void>;
}

/** De quanto em quanto tempo o histórico é relido enquanto um turno roda. */
const POLL_MS = 400;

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
 * turno roda, para que cada evento gravado apareça; mandar uma mensagem e interromper o turno.
 */
export function useConversation(id: string | undefined, poll = POLL_MS): Conversation {
  const [loaded, setLoaded] = useState<{ readonly id: string; readonly state: Loaded }>();
  const [sending, setSending] = useState(false);
  const load = useCallback(
    (target: string) =>
      window.imago.chats.history({ id: target }).then((result) =>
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
  const state = stateOf(id, loaded);
  const running = sending || (state.status === 'ready' && state.history.running);
  useEffect(() => {
    if (id === undefined || !running) return;
    const timer = setInterval(() => void load(id), poll);
    return () => clearInterval(timer);
  }, [id, running, poll, load]);
  return {
    state,
    running,
    send: async (message, target = id) => {
      if (target === undefined) return { code: 'no-chat', message: 'Nenhum chat aberto.' };
      setSending(true);
      const sent = await window.imago.chats.send({
        id: target,
        text: message.text,
        images: [...message.images],
      });
      setSending(false);
      await load(target);
      return sent.ok ? undefined : sent.error;
    },
    stop: async () => {
      if (id !== undefined) await window.imago.chats.stop({ id });
    },
  };
}
