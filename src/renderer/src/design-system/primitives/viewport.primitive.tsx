import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';

/** Onde a área está na janela do app, em pixels da página do app. */
interface ViewportBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ViewportProps {
  /** Recebe onde a área está a cada mudança (ela anda junto com as janelas), e `null` quando some. */
  readonly onBounds: (bounds: ViewportBounds | null) => void;
  /** O que aparece no centro enquanto nada a cobre (o convite a abrir uma aba). */
  readonly children?: ReactNode;
}

/**
 * Onde a área está agora (`null` sem tamanho: escondida, fora da tela). Com uma sobreposição modal
 * aberta, também `null`: o que o Electron desenha por cima da página ficaria na frente dela.
 */
function measure(element: HTMLElement | null): ViewportBounds | null {
  if (element?.ownerDocument.querySelector('dialog[open]')) return null;
  const box = element?.getBoundingClientRect();
  if (!box || box.width < 1 || box.height < 1) return null;
  return {
    x: Math.round(box.left),
    y: Math.round(box.top),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
}

/**
 * A área de uma janela onde aparece algo que não é da página do app (a página do navegador
 * embutido, desenhada pelo Electron por cima): ocupa o espaço que sobra e conta onde está a cada
 * quadro em que muda, porque ela anda sem mudar de tamanho (a barra lateral recolhe, as janelas
 * trocam de lugar). Ao sumir, conta `null`.
 */
export function Viewport({ onBounds, children }: ViewportProps): ReactElement {
  const area = useRef<HTMLDivElement>(null);
  const report = useRef(onBounds);
  useEffect(() => {
    report.current = onBounds;
  });
  useEffect(() => {
    let frame = 0;
    let last = '';
    const follow = (): void => {
      const bounds = measure(area.current);
      const key = JSON.stringify(bounds);
      if (key !== last) report.current(bounds);
      last = key;
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(frame);
      report.current(null);
    };
  }, []);
  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center bg-chrome p-6"
      ref={area}
    >
      {children}
    </div>
  );
}
