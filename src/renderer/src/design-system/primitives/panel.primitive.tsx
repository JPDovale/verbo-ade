import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { Footer } from './footer.primitive';

const LAYOUTS = {
  /** Uma coluna de leitura, do topo para baixo. */
  column: 'flex flex-col gap-5 py-5 motion-safe:not-in-data-frame:animate-enter',
  /** No centro da janela, nos dois eixos (as boas-vindas). */
  centered:
    'flex flex-1 flex-col items-center justify-center gap-5 py-5 motion-safe:not-in-data-frame:animate-enter',
} as const;

/** A distância do fim (em pixels) que ainda conta como "no fim", para acompanhar o que chega. */
const NEAR_END = 48;

export interface PanelProps {
  readonly children: ReactNode;
  readonly layout?: keyof typeof LAYOUTS;
  /**
   * O que fica preso no fundo (a caixa de mensagem), dentro da mesma área que rola e na mesma
   * coluna do conteúdo: a barra de rolagem vai até embaixo, e as larguras batem.
   */
  readonly footer?: ReactNode;
  /** Acompanha o conteúdo que cresce (uma resposta chegando), enquanto a pessoa estiver no fim. */
  readonly follow?: boolean;
  /** Com o fundo da janela, para quando fica numa seção lateral (que não tem um). */
  readonly canvas?: boolean;
}

/**
 * O conteúdo de uma janela: rola sozinho, com o lugar da barra reservado (nada pula quando ela
 * aparece), numa coluna, a mesma em toda janela, que entra com a transição do app (menos dentro do
 * quadro de uma janela com abas: trocar de aba não pisca). Um `footer` fica preso no
 * fundo, na mesma coluna; com `follow`, quem está no fim continua no fim enquanto o conteúdo cresce.
 */
export function Panel({
  children,
  layout = 'column',
  footer,
  follow = false,
  canvas = false,
}: PanelProps): ReactElement {
  const area = useRef<HTMLElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  useEffect(() => {
    const scroller = area.current;
    const content = column.current;
    if (!follow || !scroller || !content || typeof ResizeObserver === 'undefined') return;
    scroller.scrollTop = scroller.scrollHeight;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [follow]);
  return (
    <main
      className={`scrollbar-stable min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6${canvas ? ' bg-canvas' : ''}`}
      onScroll={(event) => {
        const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
        atEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
      }}
      ref={area}
    >
      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col" ref={column}>
        <div className={LAYOUTS[layout]}>{children}</div>
        {footer !== undefined && <Footer>{footer}</Footer>}
      </div>
    </main>
  );
}
