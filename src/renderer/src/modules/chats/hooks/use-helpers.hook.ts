import { createContext, useContext, type Provider } from 'react';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Status } from './use-status.hook';

/** O que uma conversa precisa para mostrar os subagentes que chamou como processos. */
export interface Helpers {
  /** Os chats que se sabem: entre eles, os subagentes. */
  readonly chats: readonly Chat[];
  /** O que cada um está fazendo. */
  readonly statusOf: (chat: Chat) => Status;
  /** Abre o chat de um subagente ao lado da conversa. */
  readonly open: (id: string) => void;
}

const Helping = createContext<Helpers | undefined>(undefined);

/**
 * Os subagentes que as chamadas da `run_subagents` abriram: quem mostra a conversa diz como achá-los
 * e abri-los, pelo `Provider`, e cada chamada lá dentro pergunta (`helpers`; sem ele, ela só mostra as
 * partes, sem abrir).
 */
export function useHelpers(): {
  readonly helpers: Helpers | undefined;
  readonly Provider: Provider<Helpers | undefined>;
} {
  return { helpers: useContext(Helping), Provider: Helping.Provider };
}
