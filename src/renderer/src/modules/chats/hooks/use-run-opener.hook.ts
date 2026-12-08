import { createContext, useContext, type Provider } from 'react';

/** Onde uma bateria rodou: a execução da fila de testes e a raiz do projeto. */
export interface RunPlace {
  readonly id: string;
  readonly project: string;
}

/** Abre, numa janela ao lado, a execução da fila de testes em que uma rodada de evals rodou. */
type Open = (run: RunPlace) => void;

const Opening = createContext<Open | undefined>(undefined);

/**
 * Como uma rodada de evals de um chat abre os testes em que rodou: quem mostra a conversa diz como,
 * pelo `Provider` (numa janela ao lado), e a rodada lá dentro pergunta (`open`; sem ele, ela não leva
 * a lugar nenhum).
 */
export function useRunOpener(): {
  readonly open: Open | undefined;
  readonly Provider: Provider<Open | undefined>;
} {
  return { open: useContext(Opening), Provider: Opening.Provider };
}
