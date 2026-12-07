import { useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Answer, ImageInput } from '../../../../../shared/schemas/chat.schema';
import { useHistories, type History, type Loaded } from './use-histories.hook';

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
  /**
   * Leva a mensagem ao turno que está rodando no chat aberto, sem esperar ele terminar: o erro, se
   * ela não entrou.
   */
  readonly steer: (message: Message) => Promise<AppError | undefined>;
  /** Interrompe o turno do chat aberto. */
  readonly stop: () => Promise<void>;
  /** Responde o pedido que o turno do chat aberto fez (uma permissão, perguntas). */
  readonly answer: (ask: string, answer: Answer) => Promise<void>;
}

/** O estado do chat aberto: nenhum, o que foi lido para ele, ou ainda lendo (o lido é de outro chat). */
function stateOf(id: string | undefined, loaded: Loaded | undefined): ConversationState {
  if (id === undefined) return { status: 'idle' };
  return loaded ?? { status: 'loading' };
}

/**
 * Onde está o último fim de turno do histórico (-1: nenhum). Os eventos só crescem no fim, então um
 * turno novo terminado leva o último fim para depois.
 */
function lastEndOf(history: History): number {
  return history.events.findLastIndex((event) => event.type === 'end');
}

/**
 * Se a mensagem mandada daqui ainda segura o chat: até a resposta do `send` chegar, a não ser que o
 * histórico já mostre o turno dela terminado (um fim depois do último, nada rodando). Assim, uma resposta que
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
  return history.running || lastEndOf(history) <= before;
}

/**
 * O chat aberto (`id`): o histórico, lido ao abrir e, enquanto um turno roda, a cada evento que o
 * servidor grava (só o que veio depois, pelo cursor); mandar uma mensagem, responder o pedido do turno
 * e interrompê-lo. Aberto e parado, o chat conta como visto (deixa de ser não lido). O envio vale só
 * para o chat a que a mensagem foi: a janela que passa a mostrar outro chat não o herda.
 */
export function useConversation(
  id: string | undefined,
  /** Se a pessoa está vendo o chat (a aba dele à mostra, o app em foco): só assim ele conta como lido. */
  watching = true,
): Conversation {
  const { loaded, reload: load } = useHistories(id === undefined ? [] : [id]);
  /** Os chats com uma mensagem mandada daqui esperando o turno, e quantos fins eles tinham antes. */
  const [sending, setSending] = useState<ReadonlyMap<string, number | undefined>>(new Map());
  const state = stateOf(id, id === undefined ? undefined : loaded.get(id));
  const remote = state.status === 'ready' && state.history.running;
  const running = remote || (id !== undefined && holding(sending, id, state));
  const idle = state.status === 'ready' && !running;
  useEffect(() => {
    if (id !== undefined && idle && watching) void window.verbo.chats.seen({ id });
  }, [id, idle, watching]);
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
      const known = loaded.get(target);
      const ends = known?.status === 'ready' ? lastEndOf(known.history) : undefined;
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
    steer: async (message) => {
      if (id === undefined) return { code: 'no-chat', message: 'Nenhum chat aberto.' };
      const steered = await window.verbo.chats.steer({
        id,
        text: message.text,
        images: [...message.images],
      });
      await load(id);
      return steered.ok ? undefined : steered.error;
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
