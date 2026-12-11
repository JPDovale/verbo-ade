import { useEffect, useRef, type ReactElement, type ReactNode, type RefObject } from 'react';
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

/** As teclas que rolam para cima: as outras não tiram do fim quem está nele. */
const KEYS_UP: readonly string[] = ['ArrowUp', 'PageUp', 'Home'];

/**
 * Ouve a pessoa rolando o que rola: a roda ou as teclas para cima (com o foco dentro dele), o dedo
 * e a barra de rolagem. O gesto liga `moving`, que vale até a rolagem que ele começou parar
 * (`scrollend`, depois da inércia, que ainda rola várias vezes). Devolve como parar de ouvir.
 */
function listen(scroller: HTMLElement, moving: RefObject<boolean>): () => void {
  const listening = new AbortController();
  const { signal } = listening;
  const start = (): void => {
    moving.current = true;
  };
  // Para baixo, a roda e as teclas não tiram do fim quem está nele.
  const wheel = (event: WheelEvent): void => {
    if (event.deltaY < 0) start();
  };
  const key = (event: KeyboardEvent): void => {
    if (KEYS_UP.includes(event.key)) start();
  };
  // Na barra: o ponteiro no próprio que rola, depois da largura do conteúdo (a barra fica fora dela).
  const press = (event: PointerEvent): void => {
    if (event.target === scroller && event.offsetX >= scroller.clientWidth) start();
  };
  scroller.addEventListener('wheel', wheel, { passive: true, signal });
  scroller.addEventListener('touchmove', start, { passive: true, signal });
  scroller.addEventListener('keydown', key, { signal });
  scroller.addEventListener('pointerdown', press, { signal });
  scroller.addEventListener(
    'scrollend',
    () => {
      moving.current = false;
    },
    { signal },
  );
  return () => listening.abort();
}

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
   * Abre no fim e acompanha o conteúdo que cresce (uma resposta chegando, as imagens carregando),
   * enquanto a pessoa estiver no fim; só ela, rolando de propósito (a roda, o toque, as teclas, a
   * barra), solta o fim: a rolagem que o navegador ou a lista fazem sozinhos não solta. O `footer`
   * entrar ou sair não remonta o que rola, e o acompanhamento segue.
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
  // A pessoa rolando (`listen`): só a rolagem dela solta o fim; sem gesto, nunca solta.
  const moving = useRef(false);
  // O que a janela mostrava da última vez que foi ao fim: mostrar outra coisa a leva de volta.
  const anchored = useRef(anchor);
  useEffect(() => {
    const scroller = area.current;
    const content = column.current;
    if (!follow || !scroller || !content || typeof ResizeObserver === 'undefined') return;
    // Ao abrir (ou trocar o que mostra, ou montar de novo), começa no fim; o que chega depois (o
    // histórico, as imagens, a lista revelando acima, a janela voltando a aparecer numa aba) o
    // mantém lá até a pessoa subir de propósito.
    if (anchored.current !== anchor) {
      atEnd.current = true;
      moving.current = false;
    }
    anchored.current = anchor;
    const stick = (): void => {
      if (atEnd.current) scroller.scrollTop = scroller.scrollHeight;
    };
    stick();
    const observer = new ResizeObserver(stick);
    observer.observe(content);
    observer.observe(scroller);
    const deaf = listen(scroller, moving);
    return () => {
      observer.disconnect();
      deaf();
    };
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
          const near = scrollHeight - scrollTop - clientHeight < NEAR_END;
          // Perto do fim, por qualquer caminho, acompanha; longe, só se a pessoa subiu: a ancoragem
          // do navegador, a lista ajustando o topo e o conteúdo crescendo não contam.
          if (near || moving.current) atEnd.current = near;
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
