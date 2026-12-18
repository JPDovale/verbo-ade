import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';

export interface FitProps {
  readonly children: ReactNode;
  /**
   * A cada mudança de tamanho: a largura que o que está dentro tem para caber (a desta área, mais a
   * das vizinhas que crescem, como o espaço que sobra na barra) e a que ele ocupa sem apertar, em
   * pixels.
   */
  readonly onFit: (room: number, width: number) => void;
  /**
   * A forma do que está dentro agora (o passo dos quadros): quando muda, a área mede de novo, mesmo
   * sem mudar de tamanho (uma forma que esconde o que não havia), sem montar de novo o que está dentro.
   */
  readonly shape?: string;
}

/** A largura de um elemento agora, em pixels. */
function widthOf(element: Element): number {
  return element.getBoundingClientRect().width;
}

/** As vizinhas da área que crescem (o espaço que sobra numa barra): o lugar delas pode ser dela. */
function spareOf(area: HTMLElement): Element[] {
  return Array.from(area.parentElement?.children ?? []).filter(
    (sibling) => sibling !== area && Number(getComputedStyle(sibling).flexGrow) > 0,
  );
}

/**
 * Diz a largura que a área tem para caber (com as vizinhas que crescem, lidas de novo a cada medida:
 * uma pode ter entrado ou saído) e a do que está dentro, em pixels inteiros.
 */
function measure(outer: HTMLElement, inner: Element, onFit: FitProps['onFit']): void {
  const room = spareOf(outer).reduce((sum, sibling) => sum + widthOf(sibling), widthOf(outer));
  onFit(Math.round(room), Math.round(widthOf(inner)));
}

/**
 * Uma área, numa linha, que diz o quanto cabe nela e o quanto o que está dentro ocupa (sem apertar),
 * para quem a usa escolher o que mostrar: apertada, ela encolhe, e o que está dentro passa da borda
 * até quem a usa mostrar menos. O que está dentro fica à direita.
 */
export function Fit({ children, onFit, shape }: FitProps): ReactElement {
  const area = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const report = useRef(onFit);
  const observer = useRef<ResizeObserver | null>(null);
  const measured = useRef(shape);
  useEffect(() => {
    report.current = onFit;
  });
  useEffect(() => {
    const outer = area.current;
    const inner = content.current;
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(() => measure(outer, inner, report.current));
    [outer, inner, ...spareOf(outer)].forEach((element) => watcher.observe(element));
    observer.current = watcher;
    return () => {
      watcher.disconnect();
      observer.current = null;
    };
  }, []);
  // Uma forma nova pode ter a mesma largura (esconde o que não havia), e o observador não avisaria.
  // Deixar de observar o que está dentro e observar de novo abre uma observação nova, que ele avisa
  // logo, com a medida da forma nova, sem montar de novo o que está dentro.
  useEffect(() => {
    const inner = content.current;
    if (measured.current === shape || !inner) return;
    measured.current = shape;
    observer.current?.unobserve(inner);
    observer.current?.observe(inner);
  }, [shape]);
  return (
    <div className="flex min-w-0 justify-end" ref={area}>
      <div className="flex shrink-0 items-center gap-1" ref={content}>
        {children}
      </div>
    </div>
  );
}
