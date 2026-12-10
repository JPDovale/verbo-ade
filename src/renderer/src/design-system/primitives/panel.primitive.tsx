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
   * O que fica no fundo (a caixa de mensagem), embaixo da área que rola e fora dela, na mesma
   * coluna do conteúdo (com o lugar da barra de rolagem reservado também, para as larguras baterem):
   * nada do que rola passa por baixo dele. Ele entrar ou sair não remonta o que rola: a posição fica.
   */
  readonly footer?: ReactNode;
  /**
   * Abre no fim e acompanha o conteúdo que cresce (uma resposta chegando), enquanto a pessoa estiver
   * no fim; o `footer` entrar ou sair não remonta o que rola, e o acompanhamento segue.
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
 * quadro de uma janela com abas: trocar de aba não pisca). Um `footer` fica embaixo, fora do que
 * rola, na mesma coluna; com `follow`, quem está no fim continua no fim enquanto o conteúdo cresce.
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
  const width = reading ? 'mx-auto max-w-3xl ' : '';
  // A mesma árvore com e sem `footer`: a caixa sair (um pedido de confirmação no lugar dela) ou
  // voltar não remonta o que rola, que fica onde estava (e no fim, para quem estava no fim).
  return (
    <div className={`flex min-h-0 min-w-0 flex-1 flex-col${canvas ? ' bg-canvas' : ''}`}>
      <main
        className="scrollbar-stable min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6"
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          // Escondida (uma aba atrás de outra), a janela não tem altura: não conta como subir.
          if (clientHeight === 0) return;
          atEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
        }}
        ref={area}
      >
        <div className={`${width}flex min-h-full w-full flex-col`} ref={column}>
          <div className={LAYOUTS[layout]}>{children}</div>
        </div>
      </main>
      {footer !== undefined && (
        <div className="scrollbar-stable shrink-0 overflow-hidden px-6">
          <div className={`${width}w-full`}>
            <Footer>{footer}</Footer>
          </div>
        </div>
      )}
    </div>
  );
}
