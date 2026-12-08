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
  /**
   * Abre no fim e acompanha o conteúdo que cresce (uma resposta chegando), enquanto a pessoa estiver
   * no fim.
   */
  readonly follow?: boolean;
  /** O que a janela mostra (o chat aberto): quando muda, ela volta ao fim. */
  readonly anchor?: string | undefined;
  /** Com o fundo da janela, para quando fica numa seção lateral (que não tem um). */
  readonly canvas?: boolean;
  /**
   * Numa coluna de leitura, de largura limitada e no centro (a conversa de um chat). Sem ela, o
   * conteúdo ocupa a largura toda da janela.
   */
  readonly reading?: boolean;
}

/**
 * O conteúdo de uma janela: rola sozinho, com o lugar da barra reservado (nada pula quando ela
 * aparece), na largura toda (ou, `reading`, numa coluna de leitura no centro), que entra com a transição do app (menos dentro do
 * quadro de uma janela com abas: trocar de aba não pisca). Um `footer` fica preso no
 * fundo, na mesma coluna; com `follow`, quem está no fim continua no fim enquanto o conteúdo cresce.
 */
export function Panel({
  children,
  layout = 'column',
  footer,
  follow = false,
  anchor,
  canvas = false,
  reading = false,
}: PanelProps): ReactElement {
  const area = useRef<HTMLElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  // O que a janela mostrava da última vez que foi ao fim: mostrar outra coisa a leva de volta.
  const anchored = useRef(anchor);
  useEffect(() => {
    const scroller = area.current;
    const content = column.current;
    if (!follow || !scroller || !content || typeof ResizeObserver === 'undefined') return;
    // Ao abrir (ou trocar o que mostra), começa no fim; o que chega depois (o histórico, as imagens,
    // a janela voltando a aparecer numa aba) o mantém lá enquanto a pessoa não subir.
    if (anchored.current !== anchor) atEnd.current = true;
    anchored.current = anchor;
    const stick = (): void => {
      if (atEnd.current) scroller.scrollTop = scroller.scrollHeight;
    };
    stick();
    const observer = new ResizeObserver(stick);
    observer.observe(content);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [follow, anchor]);
  return (
    <main
      className={`scrollbar-stable min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6${canvas ? ' bg-canvas' : ''}`}
      onScroll={(event) => {
        const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
        // Escondida (uma aba atrás de outra), a janela não tem altura: não conta como subir.
        if (clientHeight === 0) return;
        atEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
      }}
      ref={area}
    >
      <div
        className={`${reading ? 'mx-auto max-w-3xl ' : ''}flex min-h-full w-full flex-col`}
        ref={column}
      >
        <div className={LAYOUTS[layout]}>{children}</div>
        {footer !== undefined && <Footer>{footer}</Footer>}
      </div>
    </main>
  );
}
