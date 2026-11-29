import {
  createContext,
  createElement,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import eclipse from '../../assets/pack-eclipse.svg?raw';

/** O pacote em uso: o texto do SVG que desenha os mascotes e as marcas. Sem escolha, o Eclipse. */
const Pack = createContext<string>(eclipse);

/** Os elementos que um pacote pode usar: formas e gradientes, nada que rode, carregue ou estilize. */
const TAGS = new Set([
  'g',
  'defs',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
]);

/** Os atributos aceitos, cada um com o nome que o React espera. */
const ATTRIBUTES: Readonly<Record<string, string>> = {
  id: 'id',
  d: 'd',
  cx: 'cx',
  cy: 'cy',
  r: 'r',
  rx: 'rx',
  ry: 'ry',
  x: 'x',
  y: 'y',
  x1: 'x1',
  x2: 'x2',
  y1: 'y1',
  y2: 'y2',
  width: 'width',
  height: 'height',
  points: 'points',
  transform: 'transform',
  offset: 'offset',
  fill: 'fill',
  stroke: 'stroke',
  opacity: 'opacity',
  mask: 'mask',
  gradientUnits: 'gradientUnits',
  gradientTransform: 'gradientTransform',
  maskUnits: 'maskUnits',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-opacity': 'strokeOpacity',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'clip-path': 'clipPath',
  'shape-rendering': 'shapeRendering',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
};

/** As cores além da do agente: quem as pede pinta o seu currentColor com elas. */
const PAINTS: Readonly<Record<string, string>> = {
  ink: 'text-mascot-ink',
  glint: 'text-mascot-glint',
};

/* O jeito de cada um: como pisca e para onde olha (a luz, lean, acompanha o olhar). */
const BLINKS = [
  'origin-center transform-fill motion-safe:animate-blink-a',
  'origin-center transform-fill motion-safe:animate-blink-b',
  'origin-center transform-fill motion-safe:animate-blink-c',
  'origin-center transform-fill motion-safe:animate-blink-d',
] as const;
const GLANCES = [
  'motion-safe:animate-glance-a',
  'motion-safe:animate-glance-b',
  'motion-safe:animate-glance-c',
  'motion-safe:animate-glance-d',
] as const;
const LEANS = [
  'origin-center motion-safe:animate-lean-a',
  'origin-center motion-safe:animate-lean-b',
  'origin-center motion-safe:animate-lean-c',
  'origin-center motion-safe:animate-lean-d',
] as const;

/** Os movimentos que um pacote pede pelo nome (`data-motion`), iguais para todos os agentes. */
const MOTIONS: Readonly<Record<string, string>> = {
  breathe: 'origin-center motion-safe:animate-mascot-breathe',
  doze: 'origin-center motion-safe:animate-mascot-doze',
  halo: 'origin-center motion-safe:animate-mascot-halo',
  flare: 'origin-center motion-safe:animate-mascot-flare',
  drift: 'origin-center motion-safe:animate-mascot-drift',
  whirl: 'origin-center motion-safe:animate-mascot-whirl',
  spin: 'origin-center motion-safe:animate-mascot-spin',
  scan: 'motion-safe:animate-mascot-scan',
  ping: 'origin-center opacity-0 motion-safe:animate-mascot-ping',
  burst: 'origin-center opacity-0 motion-safe:animate-mascot-burst',
  cheer: 'origin-center motion-safe:animate-mascot-cheer',
  orbit: 'motion-safe:animate-mascot-orbit',
  dim: 'opacity-30',
};

/** Até onde o cursor é notado, em pixels a partir do centro do desenho. */
const SIGHT = 170;

/** O que um agente está fazendo. */
export type PackState = 'idle' | 'working' | 'asking' | 'done' | 'sleeping';

/** Desenhar com o pacote em uso. */
interface Drawing {
  /** O que se desenha: o mascote de um agente ou a marca de um provedor. */
  readonly subject: 'agent' | 'mark';
  /** O formato do avatar (só o mascote tem). */
  readonly shape?: string | undefined;
  readonly state?: PackState | undefined;
  /** De quem é o jeito de piscar e olhar. */
  readonly seed: string;
  /** Desenho pequeno (falso) deixa de fora o que o pacote marcou com `data-detail`. */
  readonly detail: boolean;
  /** O traço do logo do provedor (de 24 × 24), para quem pede `data-slot="logo"`. */
  readonly logo?: string | undefined;
}

/** Escolher o pacote de tudo o que estiver dentro. */
interface Choosing {
  /** O texto do SVG do pacote; sem ele, o Eclipse. */
  readonly source: string | undefined;
  readonly children: ReactNode;
}

export type PackArtProps = Drawing | Choosing;

/** O que se sabe de um desenho ao percorrer o pacote. */
interface View {
  readonly subject: string;
  readonly shape: string;
  readonly state: string;
  readonly detail: boolean;
  readonly logo: string;
  /** O começo dos ids, só deste desenho. */
  readonly prefix: string;
  /** O hash do agente: dele saem os olhos, a piscada e o olhar. */
  readonly hash: number;
}

/** Um número estável tirado do texto: o mesmo agente tem sempre o mesmo jeito. */
function hashOf(seed: string): number {
  return Array.from(seed).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
}

/** O elemento aparece neste desenho? Cada condição presente precisa incluir o valor dele. */
function shown(element: Element, view: View): boolean {
  const conditions = [
    ['data-for', view.subject],
    ['data-shape', view.shape],
    ['data-state', view.state],
    ['data-manner', String(view.hash % 4)],
  ] as const;
  if (element.hasAttribute('data-detail') && !view.detail) return false;
  return conditions.every(([name, value]) => {
    const wanted = element.getAttribute(name);
    return wanted === null || wanted.split(/\s+/).includes(value);
  });
}

/** A classe do movimento pedido (`"breathe sleeping:doze"`: o padrão e o de um estado). */
function motionOf(element: Element, view: View): string | undefined {
  const tokens = (element.getAttribute('data-motion') ?? '').split(/\s+/);
  const own = tokens.find((token) => token.startsWith(`${view.state}:`))?.split(':')[1];
  const name = own ?? tokens.find((token) => !token.includes(':')) ?? '';
  const varied: Readonly<Record<string, string | undefined>> = {
    blink: BLINKS[(view.hash >>> 4) % 4],
    glance: GLANCES[(view.hash >>> 8) % 4],
    lean: LEANS[(view.hash >>> 8) % 4],
  };
  return varied[name] ?? MOTIONS[name];
}

/** Um valor de atributo: `url(#x)` aponta para o id deste desenho; qualquer outro url é recusado. */
function valueOf(name: string, value: string, prefix: string): string | undefined {
  if (name === 'id') return `${prefix}${value}`;
  if (!value.toLowerCase().includes('url(')) return value;
  const local = /^url\(#([\w-]+)\)$/.exec(value)?.[1];
  return local === undefined ? undefined : `url(#${prefix}${local})`;
}

function propsOf(element: Element, view: View): Record<string, string> {
  const accepted = Array.from(element.attributes).flatMap(({ name, value }) => {
    const prop = ATTRIBUTES[name];
    const kept = prop === undefined ? undefined : valueOf(name, value, view.prefix);
    return prop === undefined || kept === undefined ? [] : [[prop, kept] as const];
  });
  const paint = PAINTS[element.getAttribute('class') ?? ''];
  return {
    ...Object.fromEntries(accepted),
    ...(paint === undefined ? {} : { className: paint }),
  };
}

/** O que vai dentro do elemento: os filhos e, no lugar do logo, o traço dele. */
function childrenOf(element: Element, view: View): ReactNode[] {
  const children = Array.from(element.children, (child, index) => draw(child, view, index));
  if (element.getAttribute('data-slot') !== 'logo') return children;
  return [...children, createElement('path', { key: 'logo', d: view.logo, fillRule: 'evenodd' })];
}

/** Um elemento do pacote como elemento do React, com o movimento num grupo em volta dele. */
function draw(element: Element, view: View, key: number): ReactNode {
  if (!TAGS.has(element.localName) || !shown(element, view)) return null;
  const follows = element.hasAttribute('data-follow');
  const own = createElement(
    element.localName,
    {
      key,
      ...propsOf(element, view),
      ...(follows ? { 'data-follow': '' } : {}),
    },
    ...childrenOf(element, view),
  );
  /* O movimento vai por fora: a animação não apaga o transform que o próprio elemento tiver. */
  const motion = view.subject === 'agent' ? motionOf(element, view) : undefined;
  return motion === undefined ? own : createElement('g', { key, className: motion }, own);
}

/** O SVG do pacote já lido (um texto que não é SVG não desenha nada). */
function rootOf(source: string): Element | undefined {
  const root = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  return root.localName === 'svg' ? root : undefined;
}

/**
 * O que o pacote marcou com `data-follow` (os olhos) segue o cursor que passa perto (dormindo, ou
 * para quem pediu menos movimento, não). É um deslocamento escrito direto no elemento, por fora do
 * React, para o mouse não renderizar nada.
 */
function useFollow(awake: boolean): RefObject<SVGGElement | null> {
  const art = useRef<SVGGElement>(null);
  useEffect(() => {
    const root = art.current;
    if (!root || !awake || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = (translate: string): void =>
      root.querySelectorAll<SVGElement>('[data-follow]').forEach((element) => {
        element.style.translate = translate;
      });
    const follow = (event: MouseEvent): void => {
      const box = root.closest('svg')?.getBoundingClientRect();
      if (!box) return;
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height / 2;
      const distance = Math.hypot(x, y);
      const near = distance > 0 && distance < SIGHT;
      const reach = near ? Math.min(1, distance / 45) / distance : 0;
      move(near ? `${(x * reach * 3.5).toFixed(1)}px ${(y * reach * 2.5).toFixed(1)}px` : '');
    };
    window.addEventListener('mousemove', follow);
    return () => {
      window.removeEventListener('mousemove', follow);
      move('');
    };
  }, [awake]);
  return art;
}

/** O desenho tirado do pacote em uso. */
function Art({
  subject,
  shape = '',
  state = 'idle',
  seed,
  detail,
  logo = '',
}: Drawing): ReactElement {
  /* Um começo de id só deste desenho (o do React, sem os sinais que o url() não aceita). */
  const prefix = `pack-${useId().replace(/[^a-zA-Z0-9]/g, '')}-`;
  const source = use(Pack);
  const root = useMemo(() => rootOf(source), [source]);
  const art = useFollow(subject === 'agent' && state !== 'sleeping');
  const view = { subject, shape, state, detail, logo, prefix, hash: hashOf(seed) };
  return (
    <g className="transition-all" ref={art}>
      {root && Array.from(root.children, (child, index) => draw(child, view, index))}
    </g>
  );
}

/**
 * Os ícones do app vêm de um pacote (um SVG; o formato está em docs/icones.md). Com `source`, escolhe
 * o pacote de tudo o que estiver dentro; sem, desenha um mascote ou uma marca com o pacote em uso: só
 * o que vale para o formato, o estado e o tamanho, com os movimentos do app no que o pacote pediu.
 * O desenho vai dentro de um <svg> de 64 × 64 que dá a cor (currentColor).
 */
export function PackArt(props: PackArtProps): ReactElement {
  if ('children' in props) return <Pack value={props.source ?? eclipse}>{props.children}</Pack>;
  return <Art {...props} />;
}
