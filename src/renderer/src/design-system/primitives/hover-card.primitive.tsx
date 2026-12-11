import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

const WIDTHS = {
  /** Uma dica curta (o valor de uma barra de gráfico): da largura do texto. */
  auto: 'w-max max-w-64 gap-1 px-2.5 py-2',
  /**
   * Um cartão de detalhes (um pull request): da largura dele, sem rolar para os lados (o que não cabe
   * se corta ou quebra dentro das linhas); para baixo, rola como antes.
   */
  wide: 'w-80 gap-3 overflow-x-hidden p-3',
  /** Da largura do que o abre (uma linha da barra lateral), alinhado com ela. */
  anchor: 'anchor-width gap-2 p-2.5',
} as const;

const LAYOUTS = {
  /** Em linha, do tamanho do que mostra (um link, um ícone). */
  inline: 'inline-flex min-w-0',
  /**
   * Em linha, sem encolher abaixo do menor tamanho do que envolve (um item da barra de status, que
   * corta só o nome e nunca os números).
   */
  item: 'inline-flex',
  /** Ocupa a linha (uma linha de lista). */
  row: 'flex w-full min-w-0',
  /** Ocupa a linha e estica o que envolve até a largura dela, sem passar (um item da barra lateral). */
  stretch: 'flex w-full min-w-0 flex-col',
  /** Ocupa a altura e divide a largura com os irmãos (uma coluna de gráfico). */
  column: 'flex h-full min-w-0 flex-1',
} as const;

/** O tempo parado em cima antes de abrir, e o de sair antes de fechar (dá para ir até o painel). */
const SHOW_MS = 150;
const HIDE_MS = 120;

export interface HoverCardProps {
  /** O que abre o painel ao passar o mouse ou receber o foco. */
  readonly children: ReactNode;
  /** O que o painel mostra. */
  readonly content: ReactNode;
  readonly width?: keyof typeof WIDTHS;
  readonly layout?: keyof typeof LAYOUTS;
  /**
   * Se o que o painel mostra já está pronto: enquanto não está, ele não abre (abre uma vez só, já
   * completo, em vez de aparecer pela metade e mudar depois).
   */
  readonly ready?: boolean;
  /** A pessoa quer ver o painel (o mouse chegou, o foco veio) e ele está fechado: hora de buscar o que mostrar. */
  readonly onIntent?: () => void;
}

/**
 * Um painel de detalhes que aparece ao passar o mouse (ou com o foco do teclado) sobre o que ele
 * envolve: na camada de cima do app, embaixo e alinhado pela direita, sem ser cortado pela área que
 * rola. Sair fecha; ir até o painel o mantém aberto. Esc fecha.
 */
export function HoverCard({
  children,
  content,
  width = 'auto',
  layout = 'inline',
  ready = true,
  onIntent,
}: HoverCardProps): ReactElement {
  const [open, setOpen] = useState(false);
  /** Para onde o painel vai (aberto ou fechado) depois da espera. */
  const [wanted, setWanted] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const target = wanted && ready;
  useEffect(() => {
    if (target === open) return;
    const timer = setTimeout(() => setOpen(target), target ? SHOW_MS : HIDE_MS);
    return () => clearTimeout(timer);
  }, [target, open]);
  // Antes de pintar: o painel já sobe para a camada de cima e o Esc já fecha quando ele aparece.
  useLayoutEffect(() => {
    const element = panel.current;
    if (!open) return;
    const escape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setWanted(false);
      setOpen(false);
    };
    document.addEventListener('keydown', escape);
    if (element && typeof element.showPopover === 'function')
      element.showPopover(anchor.current ? { source: anchor.current } : undefined);
    return () => {
      document.removeEventListener('keydown', escape);
      if (element?.matches(':popover-open')) element.hidePopover();
    };
  }, [open]);
  /** O foco abre (se pronto) e fecha na hora; o mouse, depois da espera. */
  const now = (next: boolean): void => {
    setWanted(next);
    setOpen(next && ready);
  };
  const intend = (): void => {
    if (!open && !wanted) onIntent?.();
  };
  return (
    <span
      className={LAYOUTS[layout]}
      onBlur={() => now(false)}
      onFocus={() => {
        intend();
        now(true);
      }}
      onPointerEnter={() => {
        intend();
        setWanted(true);
      }}
      onPointerLeave={() => setWanted(false)}
      ref={anchor}
    >
      {children}
      {open && (
        <div
          className={`anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text ${WIDTHS[width]}`}
          popover="manual"
          ref={panel}
          role="tooltip"
        >
          {content}
        </div>
      )}
    </span>
  );
}
