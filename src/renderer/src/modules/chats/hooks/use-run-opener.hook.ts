import { createContext, useContext, type Provider } from 'react';

/** Abre a janela de uma execução da fila de testes (o id dela e a raiz do projeto). */
type Open = (run: string, project: string) => void;

const Opening = createContext<Open | undefined>(undefined);

/**
 * Como um eval de um chat abre a execução dos testes em que rodou: quem mostra a conversa diz como,
 * pelo `Provider` (numa janela ao lado), e cada eval lá dentro pergunta (`open`; sem ele, o eval não
 * leva a lugar nenhum).
 */
export function useRunOpener(): {
  readonly open: Open | undefined;
  readonly Provider: Provider<Open | undefined>;
} {
  return { open: useContext(Opening), Provider: Opening.Provider };
}
