import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { SearchField } from './search-field.primitive';

export interface PaletteProps {
  /** O que se procura: o nome da caixa e o que o campo sugere. */
  readonly label: string;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  /** Esc, ou um clique fora da caixa: quem a mostra é que a tira da tela. */
  readonly onLeave: () => void;
  /** O que a busca achou, embaixo do campo. */
  readonly children: ReactNode;
}

/**
 * Uma busca por cima do app, como a de um editor: uma caixa no alto, no centro, com o campo (que já
 * começa com o foco) e o que ele achou embaixo, sobre um fundo apagado. Enter abre o primeiro achado;
 * Esc ou um clique fora fecha.
 */
export function Palette({ label, query, onQuery, onLeave, children }: PaletteProps): ReactElement {
  const area = useRef<HTMLDialogElement>(null);
  const found = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Modal: fica na camada de cima da página; o primeiro foco dela é o campo.
    area.current?.showModal();
  }, []);
  useEffect(() => {
    const dialog = area.current;
    const press = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        // O Esc não fecha a caixa por conta própria: quem a mostra é que a tira da tela.
        event.preventDefault();
        onLeave();
      }
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
        found.current?.querySelector('button')?.click();
    };
    // Um clique no fundo (fora da caixa) cai na própria sobreposição.
    const outside = (event: MouseEvent): void => {
      if (event.target === dialog) onLeave();
    };
    dialog?.addEventListener('keydown', press);
    dialog?.addEventListener('click', outside);
    return () => {
      dialog?.removeEventListener('keydown', press);
      dialog?.removeEventListener('click', outside);
    };
  }, [onLeave]);
  return (
    <dialog
      aria-label={label}
      className="no-drag fixed inset-0 m-0 flex size-full max-h-none max-w-none flex-col items-center border-0 bg-transparent px-4 pt-20 pb-20 text-text outline-none backdrop:bg-chrome backdrop:opacity-60"
      ref={area}
    >
      <div className="relative flex max-h-full min-h-0 w-full max-w-xl flex-col gap-2 rounded-xl border border-line glass p-2">
        <SearchField label={label} onChange={onQuery} value={query} />
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto" ref={found}>
          {children}
        </div>
      </div>
    </dialog>
  );
}
