import { createContext, useContext, type Provider } from 'react';

/** Abre o visualizador numa imagem (o chat em cuja pasta ela está e o caminho). */
type Open = (chat: string, path: string) => void;

const Viewing = createContext<Open | undefined>(undefined);

/**
 * Como uma imagem de um chat abre o visualizador: quem mostra a conversa diz como, pelo `Provider`,
 * e cada imagem lá dentro pergunta (`open`; sem ele, ela não se abre).
 */
export function useViewer(): {
  readonly open: Open | undefined;
  readonly Provider: Provider<Open | undefined>;
} {
  return { open: useContext(Viewing), Provider: Viewing.Provider };
}
