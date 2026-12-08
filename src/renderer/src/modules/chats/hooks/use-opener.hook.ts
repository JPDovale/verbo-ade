import { createContext, useContext, type Provider } from 'react';

/**
 * O que uma faixa da conversa abre numa janela ao lado: a execução da fila de testes (com o projeto;
 * sem ele, o do chat) ou um sandbox.
 */
export type Target =
  | {
      readonly kind: 'test-run';
      readonly id: string;
      readonly project?: string | undefined;
      /** O chat de onde veio: o projeto dele, quando a execução não diz o seu. */
      readonly chat?: string | undefined;
    }
  | { readonly kind: 'sandbox'; readonly id: string };

type Open = (target: Target) => void;

const Opening = createContext<Open | undefined>(undefined);

/**
 * Como uma faixa de um chat (uma rodada de evals, os testes, um sandbox) abre o que mostra: quem
 * mostra a conversa diz como, pelo `Provider` (numa janela ao lado), e a faixa lá dentro pergunta
 * (`open`; sem ele, ela não leva a lugar nenhum).
 */
export function useOpener(): {
  readonly open: Open | undefined;
  readonly Provider: Provider<Open | undefined>;
} {
  return { open: useContext(Opening), Provider: Opening.Provider };
}
