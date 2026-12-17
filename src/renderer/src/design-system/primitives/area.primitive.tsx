import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';

/** O quanto da largura (ou da altura) cada área leva, em relação às vizinhas: de 1 a 48. */
const GROWS = {
  1: 'grow-1',
  2: 'grow-2',
  3: 'grow-3',
  4: 'grow-4',
  5: 'grow-5',
  6: 'grow-6',
  7: 'grow-7',
  8: 'grow-8',
  9: 'grow-9',
  10: 'grow-10',
  11: 'grow-11',
  12: 'grow-12',
  13: 'grow-13',
  14: 'grow-14',
  15: 'grow-15',
  16: 'grow-16',
  17: 'grow-17',
  18: 'grow-18',
  19: 'grow-19',
  20: 'grow-20',
  21: 'grow-21',
  22: 'grow-22',
  23: 'grow-23',
  24: 'grow-24',
  25: 'grow-25',
  26: 'grow-26',
  27: 'grow-27',
  28: 'grow-28',
  29: 'grow-29',
  30: 'grow-30',
  31: 'grow-31',
  32: 'grow-32',
  33: 'grow-33',
  34: 'grow-34',
  35: 'grow-35',
  36: 'grow-36',
  37: 'grow-37',
  38: 'grow-38',
  39: 'grow-39',
  40: 'grow-40',
  41: 'grow-41',
  42: 'grow-42',
  43: 'grow-43',
  44: 'grow-44',
  45: 'grow-45',
  46: 'grow-46',
  47: 'grow-47',
  48: 'grow-48',
} as const;

const DIRECTIONS = { row: 'flex-row', column: 'flex-col' } as const;

type Grow = keyof typeof GROWS;

/** O peso dado, inteiro e dentro da escala. */
function growOf(weight: number): Grow {
  const rounded = Math.round(weight);
  if (rounded < 1) return 1;
  return rounded > 48 ? 48 : (rounded as Grow);
}

export interface AreaProps {
  readonly children: ReactNode;
  /** O quanto ela leva do espaço, em relação às vizinhas (o padrão é 12). */
  readonly weight?: number;
  readonly direction?: keyof typeof DIRECTIONS;
  /** Escondida, mas ainda montada (uma aba que não está à mostra guarda o que tem). */
  readonly hidden?: boolean;
  /**
   * Recebe a largura e a altura dela, em pixels, a cada mudança (o palco das janelas decide se cabe
   * outra, ao lado ou embaixo).
   */
  readonly onSize?: ((width: number, height: number) => void) | undefined;
  /**
   * O quadro de uma janela com abas: entra uma vez só, quando nasce, com a transição do app (voltar
   * a aparecer, depois de escondido, não repete), e o que há dentro (cada aba) não entra de novo.
   */
  readonly frame?: boolean;
  /**
   * O quadro nasce parado, sem a transição de entrada: ele não está chegando, só aparecendo de novo
   * (a mesa de uma máquina que volta à tela numa troca de foco). Só vale ao nascer.
   */
  readonly still?: boolean;
}

/** Uma área das janelas (uma coluna, ou uma janela numa coluna), do tamanho do peso dela. */
export function Area({
  children,
  weight = 12,
  direction = 'column',
  hidden = false,
  onSize,
  frame = false,
  still = false,
}: AreaProps): ReactElement {
  const element = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(frame && !still);
  const report = useRef(onSize);
  useEffect(() => {
    report.current = onSize;
  });
  const measured = onSize !== undefined;
  useEffect(() => {
    const area = element.current;
    if (!measured || !area || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const { width, height } = area.getBoundingClientRect();
      if (width > 0) report.current?.(Math.round(width), Math.round(height));
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [measured]);
  return (
    <div
      className={`flex min-h-0 min-w-0 basis-0 ${GROWS[growOf(weight)]} ${DIRECTIONS[direction]}${entering ? ' motion-safe:animate-enter' : ''}`}
      data-frame={frame || undefined}
      hidden={hidden}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setEntering(false);
      }}
      ref={element}
    >
      {children}
    </div>
  );
}
