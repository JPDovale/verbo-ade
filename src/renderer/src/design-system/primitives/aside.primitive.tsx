import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { IconButton } from './icon-button.primitive';

/**
 * A largura da janela, em pixels, que cabe a conversa e a seção aberta ao lado. Numa mais estreita (a
 * tela dividida), a seção começa recolhida e, aberta, flutua sobre a conversa.
 */
const ROOMY = 1200;

/** A seção aberta presa ao lado da conversa, quando cabe. */
const DOCKED = 'flex w-96 max-w-1/2 shrink-0 flex-col border-l border-line';
/** A faixa estreita: recolhida, ou embaixo do quadro que flutua. */
const STRIP = 'relative flex min-h-0 w-9 shrink-0 flex-col border-l border-line';

export interface AsideProps {
  /** O nome da seção: o título dela aberta, e o nome para quem não a vê. */
  readonly label: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** O nome do botão que abre a seção, recolhida. */
  readonly showLabel: string;
  /** O nome do botão que recolhe a seção, aberta. */
  readonly hideLabel: string;
  /** Recolhida, o que continua à vista embaixo do botão (os pontos de estado). */
  readonly marks?: ReactNode;
  /**
   * No lugar de `marks`, quando o que fica à vista abre a seção (um atalho): desenha as marcas com o
   * que a abre.
   */
  readonly renderMarks?: (open: () => void) => ReactNode;
  /** O que a seção mostra aberta (recolhida, nada disso é montado). */
  readonly children: ReactNode;
}

/**
 * A seção lateral de uma janela, presa à direita, com uma linha entre cada parte (o contexto, as
 * worktrees, os sandboxes, os testes). Recolhida, é uma faixa estreita com o botão de abrir e as
 * marcas de estado. Aberta, fica ao lado da conversa quando a janela tem espaço para as duas; numa
 * janela estreita (a tela dividida), começa recolhida, mesmo que a pessoa a tenha deixado aberta, e
 * aberta flutua sobre a conversa, num quadro da altura do que mostra, em vez de espremê-la.
 */
export function Aside({
  label,
  open,
  onToggle,
  showLabel,
  hideLabel,
  marks,
  renderMarks,
  children,
}: AsideProps): ReactElement {
  const place = useRef<HTMLElement>(null);
  const [squeezed, setSqueezed] = useState(false);
  const [roomy, setRoomy] = useState(true);
  // Antes de pintar, e a cada mudança de tamanho da janela: cabe a seção ao lado, ou ela flutua. Sem
  // espaço ao abrir a janela, ela começa recolhida.
  useLayoutEffect(() => {
    const parent = place.current?.parentElement;
    if (!parent) return;
    const fits = (): boolean => parent.clientWidth === 0 || parent.clientWidth >= ROOMY;
    const first = fits();
    setRoomy(first);
    if (!first) setSqueezed(true);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setRoomy(fits()));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  const shown = open && !squeezed;
  const reveal = (): void => {
    setSqueezed(false);
    if (!open) onToggle();
  };
  const toggle = (
    <IconButton
      icon={shown ? 'fold' : 'unfold'}
      label={shown ? hideLabel : showLabel}
      onPress={shown ? onToggle : reveal}
      shape="tiny"
    />
  );
  const body = (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 truncate text-xs text-faint">{label}</span>
        {toggle}
      </div>
      <div className="scrollbar-stable flex min-h-0 flex-1 flex-col gap-4 divide-y divide-line overflow-x-hidden overflow-y-auto pr-1 pb-3 pl-3 wrap-anywhere *:not-last:pb-4">
        {children}
      </div>
    </>
  );
  if (shown && roomy)
    return (
      <aside aria-label={label} className={DOCKED} ref={place}>
        {body}
      </aside>
    );
  return (
    <aside aria-label={label} className={STRIP} ref={place}>
      <div className="scrollbar-none flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto py-1.5">
        {!shown && toggle}
        {renderMarks ? renderMarks(reveal) : marks}
      </div>
      {shown && (
        <div className="pointer-events-none absolute inset-y-1.5 right-1.5 z-20 flex w-96 flex-col">
          <div className="pointer-events-auto flex max-h-full min-h-0 flex-col rounded-xl border border-line bg-canvas">
            {body}
          </div>
        </div>
      )}
    </aside>
  );
}
