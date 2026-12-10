import {
  memo,
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Key,
  type ReactElement,
  type ReactNode,
} from 'react';

/** Quantos itens do fim aparecem ao abrir, e quantos a mais entram cada vez que o começo chega perto. */
const WINDOW = 20;

/** A distância (em pixels) acima da área visível em que o começo já conta como perto. */
const AHEAD = 1200;

/** Avisa (`near`) quando o marcador do começo chega perto da área visível; devolve como parar. */
type Watch = (marker: Element, near: () => void) => () => void;

/** O que rola (a posição e a altura do conteúdo): é nele que o lugar de quem lê é mantido. */
interface ScrollBox {
  scrollTop: number;
  readonly scrollHeight: number;
}

/** A altura do conteúdo antes de revelar, no que rola, e de que item a revelação partiu. */
interface Kept {
  readonly box: ScrollBox;
  readonly height: number;
  readonly from: number;
}

export interface TailListProps<T> {
  readonly items: readonly T[];
  /** A chave de cada item (a do React), estável entre as renderizações. */
  readonly keyOf: (item: T, index: number) => Key;
  /** O item na tela. */
  readonly children: (item: T, index: number) => ReactNode;
  /** Quantos itens do fim aparecem ao abrir, e quantos entram a cada vez (a janela). */
  readonly size?: number;
  /** Quem avisa que o começo chegou perto: por padrão, um IntersectionObserver no que rola. */
  readonly watch?: Watch;
  /** O que rola, a partir do marcador: por padrão, o ancestral com rolagem (e as medidas dele). */
  readonly scroller?: (marker: Element) => ScrollBox | null;
}

interface ItemProps {
  readonly item: unknown;
  readonly index: number;
  render(item: unknown, index: number): ReactNode;
}

/**
 * Um item, que só renderiza de novo quando ele, a posição ou o jeito de desenhá-lo mudam: revelar os
 * de cima não redesenha os que já estavam montados.
 */
const Item = memo(function Item({ item, index, render }: ItemProps): ReactNode {
  return render(item, index);
});

/** O ancestral que rola (onde o marcador é observado); sem nenhum, a própria página. */
function scrollerOf(element: Element): Element | null {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement)
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  return null;
}

/** O começo perto: o marcador a menos de `AHEAD` pixels acima do que se vê, no ancestral que rola. */
function nearTop(marker: Element, near: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {};
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) near();
    },
    { root: scrollerOf(marker), rootMargin: `${String(AHEAD)}px 0px 0px 0px` },
  );
  observer.observe(marker);
  return () => observer.disconnect();
}

/**
 * Uma lista longa que monta só o fim (uma conversa abre no fim): os últimos `size` itens e, no
 * lugar dos anteriores, um marcador. Quando quem lê sobe e o marcador chega perto da área visível,
 * mais `size` itens entram acima (numa transição, sem travar a rolagem), até a lista inteira; o
 * navegador mantém o que se vê no lugar (a ancoragem da rolagem; no topo, onde ele não ancora, a
 * lista desce a rolagem pelo que entrou). O começo do que está montado fica onde estava: um item novo
 * no fim entra também, sem tirar nenhum de cima.
 */
export function TailList<T>({
  items,
  keyOf,
  children,
  size = WINDOW,
  watch = nearTop,
  scroller = scrollerOf,
}: TailListProps<T>): ReactElement {
  // O primeiro item montado: fixado na primeira vez que a lista tem itens, e só desce dali.
  const [start, setStart] = useState<number | null>(null);
  if (start === null && items.length > 0) setStart(Math.max(0, items.length - size));
  const first = Math.min(start ?? Math.max(0, items.length - size), items.length);
  const marker = useRef<HTMLDivElement>(null);
  const kept = useRef<Kept | null>(null);
  const hidden = first > 0;
  useEffect(() => {
    const element = marker.current;
    if (!hidden || element === null) return;
    // Observado de novo a cada passo: se o marcador continua perto, mais itens entram. Os novos
    // entram numa transição: o React desenha aos pedaços, cedendo ao navegador (a rolagem segue).
    return watch(element, () => {
      const box = scroller(element);
      kept.current = box && { box, height: box.scrollHeight, from: first };
      startTransition(() => setStart((current) => Math.max(0, (current ?? first) - size)));
    });
  }, [hidden, first, size, watch, scroller]);
  // Depois do commit que revelou: o navegador mantém o lugar sozinho (a ancoragem da rolagem), menos
  // no topo (`scrollTop` 0), onde o que entrou acima empurraria o que se via para baixo, e o marcador,
  // ainda à vista, revelaria a lista inteira em cadeia. Ali, a rolagem desce o que entrou.
  useLayoutEffect(() => {
    const before = kept.current;
    if (before === null || before.from === first) return;
    kept.current = null;
    if (before.box.scrollTop === 0) before.box.scrollTop = before.box.scrollHeight - before.height;
  }, [first]);
  return (
    <>
      {hidden && <div aria-hidden className="h-px w-full shrink-0" ref={marker} />}
      {items.slice(first).map((item, offset) => (
        <Item
          index={first + offset}
          item={item}
          key={keyOf(item, first + offset)}
          render={children}
        />
      ))}
    </>
  );
}
