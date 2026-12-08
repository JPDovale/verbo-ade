import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Button } from './button.primitive';

/** A largura (em pixels) a partir da qual a lista e o detalhe ficam lado a lado. */
const WIDE = 720;

export interface MasterDetailProps {
  /** A lista. */
  readonly master: ReactNode;
  /** O detalhe que a pessoa escolheu (sem escolha, nada). */
  readonly detail?: ReactNode;
  /** O que vai no lugar do detalhe, lado a lado, quando nada foi escolhido (o mais recente). */
  readonly fallback?: ReactNode;
  /** Voltar à lista, quando o detalhe ocupa a largura toda. */
  readonly back: { readonly label: string; readonly onPress: () => void };
}

/**
 * Uma lista e o detalhe do que se escolheu nela, do jeito que a largura da janela deixa: larga, lado a
 * lado (sem escolha, o `fallback` no lugar do detalhe); estreita (uma janela dividida), uma coisa de
 * cada vez: a lista e, escolhido algo, o detalhe com o botão de voltar. Nada rola para os lados.
 */
export function MasterDetail({ master, detail, fallback, back }: MasterDetailProps): ReactElement {
  const area = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const element = area.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setWide(element.clientWidth >= WIDE));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  if (wide)
    return (
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-6" ref={area}>
        <div className="min-w-0">{master}</div>
        <div className="min-w-0">{detail ?? fallback}</div>
      </div>
    );
  return (
    <div className="flex min-w-0 flex-col items-stretch gap-3" ref={area}>
      {detail === undefined ? (
        master
      ) : (
        <>
          <div className="flex">
            <Button icon="back" onPress={back.onPress} variant="quiet">
              {back.label}
            </Button>
          </div>
          {detail}
        </>
      )}
    </div>
  );
}
