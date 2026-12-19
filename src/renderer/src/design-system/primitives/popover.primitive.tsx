import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';

const WIDTHS = {
  /** O painel de sempre (o uso de uma conta, os limites). */
  regular: 'w-72',
  /** Mais largo, para linhas que não cabem no de sempre (os detalhes de uma máquina, num quadro). */
  wide: 'w-80',
} as const;

const ALIGNS = {
  /** Com a borda direita na do botão, abrindo para a esquerda (num item do canto direito da barra). */
  right: 'right-0',
  /** Com a borda esquerda na do botão, abrindo para a direita (num item do canto esquerdo da barra). */
  left: 'left-0',
} as const;

export interface PopoverProps {
  /** O que o botão mostra (a marca de uma conta e o uso dela). */
  readonly trigger: ReactNode;
  /** O que o botão abre, para quem não o vê (e na dica ao passar o mouse). */
  readonly label: string;
  /** O que aparece em cima, ao abrir. */
  readonly children: ReactNode;
  /** Abriu (para buscar o que mostrar de novo). */
  readonly onOpen?: () => void;
  /** A largura do painel. */
  readonly width?: keyof typeof WIDTHS;
  /** De que lado do botão o painel se alinha: o de um item à direita da barra, ou o de um à esquerda. */
  readonly align?: keyof typeof ALIGNS;
}

/**
 * Um botão pequeno, na barra de status, que abre em cima dele um painel no fundo do app (os detalhes
 * do uso de uma conta), alinhado a um dos lados do botão (à direita, sem dizer), para o painel caber
 * na janela: ao passar o mouse, fechando quando ele sai do botão e do painel, ou pelo clique (o
 * teclado). Clicar fora, apertar Esc ou o botão de novo fecha. O painel não passa da barra de
 * título: mais alto que a janela, ele rola por dentro, sem encolher o que tem (nem um título que
 * corta o texto).
 */
export function Popover({
  trigger,
  label,
  children,
  onOpen,
  width = 'regular',
  align = 'right',
}: PopoverProps): ReactElement {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      const inside = event.target instanceof Node && root.current?.contains(event.target);
      if (!inside) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const show = (): void => {
    if (!open) onOpen?.();
    setOpen(true);
  };
  return (
    // Da altura de todo item da barra; dentro de um quadro, encolhe para a borda dele caber na mesma altura.
    <div
      className="no-drag relative flex h-7 max-h-full"
      onPointerEnter={show}
      onPointerLeave={() => setOpen(false)}
      ref={root}
    >
      <button
        aria-expanded={open}
        aria-label={label}
        className="flex items-center gap-2 rounded-md px-2 transition-colors hover:bg-line"
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
        type="button"
      >
        {trigger}
      </button>
      {open && (
        <div className={`absolute ${ALIGNS[align]} bottom-full z-20 pb-1.5`}>
          <div
            className={`scrollbar-none flex max-h-popover ${WIDTHS[width]} flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-3 *:shrink-0`}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
