import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';

export interface LightboxProps {
  /** O que a sobreposição mostra, para quem não a vê. */
  readonly label: string;
  /** Em cima: o que se está vendo e o botão de fechar. */
  readonly header: ReactNode;
  /** De um lado e do outro do conteúdo (as setas). */
  readonly before: ReactNode;
  readonly after: ReactNode;
  readonly children: ReactNode;
  /** Embaixo, no centro (as bolinhas). */
  readonly footer: ReactNode;
  /** As setas do teclado e o Esc. */
  readonly onBack: () => void;
  readonly onForward: () => void;
  readonly onLeave: () => void;
}

/**
 * Uma sobreposição por cima da janela inteira do app, sobre um fundo escuro, para ver algo de perto.
 * Começa com o foco, para o teclado já valer: as setas passam e o Esc fecha.
 */
export function Lightbox({
  label,
  header,
  before,
  after,
  children,
  footer,
  onBack,
  onForward,
  onLeave,
}: LightboxProps): ReactElement {
  const area = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Modal: fica na camada de cima da página, por cima de tudo, onde quer que tenha sido desenhada.
    area.current?.showModal();
    area.current?.focus();
  }, []);
  useEffect(() => {
    const dialog = area.current;
    const keys: Readonly<Record<string, () => void>> = {
      ArrowLeft: onBack,
      ArrowRight: onForward,
      Escape: onLeave,
    };
    const press = (event: KeyboardEvent): void => {
      const act = keys[event.key];
      if (!act) return;
      // O Esc não fecha a caixa por conta própria: quem a mostra é que a tira da tela.
      event.preventDefault();
      act();
    };
    // Um botão que se desativa perderia o foco, e o teclado junto: o clique o devolve à caixa.
    const recover = (): void => dialog?.focus();
    dialog?.addEventListener('keydown', press);
    dialog?.addEventListener('click', recover, true);
    return () => {
      dialog?.removeEventListener('keydown', press);
      dialog?.removeEventListener('click', recover, true);
    };
  }, [onBack, onForward, onLeave]);
  return (
    <dialog
      aria-label={label}
      className="no-drag fixed inset-0 m-0 flex size-full max-h-none max-w-none flex-col border-0 bg-transparent p-0 text-text outline-none"
      ref={area}
      tabIndex={-1}
    >
      <div aria-hidden className="absolute inset-0 -z-10 bg-chrome opacity-95" />
      <div className="flex h-12 shrink-0 items-center gap-2.5 px-4">{header}</div>
      <div className="flex min-h-0 flex-1 items-center gap-2 px-3">
        {before}
        <div className="relative min-w-0 flex-1 self-stretch">{children}</div>
        {after}
      </div>
      <div className="flex shrink-0 justify-center px-4 py-3">{footer}</div>
    </dialog>
  );
}
