import type { ReactElement } from 'react';
import { Glyph, type GlyphProps } from './glyph.primitive';

/** O que um agente está fazendo. */
type AvatarState = keyof typeof FADES;

/** A cor de um agente: a dos olhos e a do ícone. */
type Color = NonNullable<GlyphProps['color']>;

/* A cor dos olhos é a cor do texto: eles pintam com currentColor. */
const TONES: Readonly<Record<Color, string>> = {
  red: 'text-mascot-red',
  coral: 'text-mascot-coral',
  orange: 'text-mascot-orange',
  amber: 'text-mascot-amber',
  yellow: 'text-mascot-yellow',
  lime: 'text-mascot-lime',
  green: 'text-mascot-green',
  mint: 'text-mascot-mint',
  teal: 'text-mascot-teal',
  cyan: 'text-mascot-cyan',
  sky: 'text-mascot-sky',
  blue: 'text-mascot-blue',
  indigo: 'text-mascot-indigo',
  violet: 'text-mascot-violet',
  pink: 'text-mascot-pink',
  rose: 'text-mascot-rose',
};

const SIZES = {
  /** Na marca de uma sala, junto dos outros. */
  mini: { box: 'size-5 rounded-md', asking: 'ring-1 ring-accent', dot: 'size-1.5 border' },
  /** No cabeçalho de uma janela. */
  small: { box: 'size-7 rounded-lg', asking: 'ring-2 ring-accent', dot: 'size-2 border-2' },
  /** Numa linha (a barra lateral). */
  medium: { box: 'size-10 rounded-xl', asking: 'ring-2 ring-accent', dot: 'size-2.5 border-2' },
  /** Na edição do agente, da altura do nome e da descrição juntos. */
  face: { box: 'size-18 rounded-2xl', asking: 'ring-2 ring-accent', dot: 'size-3 border-2' },
  /** Em destaque (a criação). */
  large: { box: 'size-36 rounded-4xl', asking: 'ring-2 ring-accent', dot: 'size-5 border-4' },
} as const;

/** O que cada estado faz com o rosto: dormindo, ele se apaga. */
const FADES = {
  idle: '',
  working: '',
  asking: '',
  done: '',
  sleeping: ' opacity-50',
} as const;

/*
 * O jeito de mexer os olhos de cada um, em camadas: cada camada tira a variante de uma fatia
 * diferente da semente, e os ciclos se cruzam sem andar juntos. Só se mexe quem não pediu menos
 * movimento; sem movimento, fica a pose de repouso.
 */

/**
 * Como ele estuda o trabalho, com o rosto inteiro: o olhar fixa pontos e salta entre eles, lê (passos
 * curtos para um lado e a volta de uma vez), para pensando (o olhar sobe para um lado e fica, a
 * cabeça de lado) e acha (um pulinho ou o rosto que avança), inclinando e chegando perto em parte do
 * ciclo. Quatro jeitos, cada um em cinco fases (o tempo e o atraso de cada uma), para quase nunca
 * dois agentes lerem, pensarem ou acharem juntos.
 */
const STUDIES = [
  'origin-center transform-fill motion-safe:animate-eyes-study-a1',
  'origin-center transform-fill motion-safe:animate-eyes-study-a2',
  'origin-center transform-fill motion-safe:animate-eyes-study-a3',
  'origin-center transform-fill motion-safe:animate-eyes-study-a4',
  'origin-center transform-fill motion-safe:animate-eyes-study-a5',
  'origin-center transform-fill motion-safe:animate-eyes-study-b1',
  'origin-center transform-fill motion-safe:animate-eyes-study-b2',
  'origin-center transform-fill motion-safe:animate-eyes-study-b3',
  'origin-center transform-fill motion-safe:animate-eyes-study-b4',
  'origin-center transform-fill motion-safe:animate-eyes-study-b5',
  'origin-center transform-fill motion-safe:animate-eyes-study-c1',
  'origin-center transform-fill motion-safe:animate-eyes-study-c2',
  'origin-center transform-fill motion-safe:animate-eyes-study-c3',
  'origin-center transform-fill motion-safe:animate-eyes-study-c4',
  'origin-center transform-fill motion-safe:animate-eyes-study-c5',
  'origin-center transform-fill motion-safe:animate-eyes-study-d1',
  'origin-center transform-fill motion-safe:animate-eyes-study-d2',
  'origin-center transform-fill motion-safe:animate-eyes-study-d3',
  'origin-center transform-fill motion-safe:animate-eyes-study-d4',
  'origin-center transform-fill motion-safe:animate-eyes-study-d5',
] as const;

/**
 * Como ele se concentra enquanto trabalha: as pálpebras apertam e soltam, às vezes com um squash e
 * um stretch curtos, como quem pega o fio de novo.
 */
const FOCUSES = [
  'origin-center transform-fill motion-safe:animate-eyes-focus-a',
  'origin-center transform-fill motion-safe:animate-eyes-focus-b',
  'origin-center transform-fill motion-safe:animate-eyes-focus-c',
] as const;

/**
 * Como ele chama a pessoa enquanto pergunta: chega perto, balança a cabeça e dá pulinhos. Três
 * jeitos, cada um em cinco fases, para os pulinhos não saírem juntos.
 */
const CURIOSITIES = [
  'origin-center transform-fill motion-safe:animate-eyes-curious-a1',
  'origin-center transform-fill motion-safe:animate-eyes-curious-a2',
  'origin-center transform-fill motion-safe:animate-eyes-curious-a3',
  'origin-center transform-fill motion-safe:animate-eyes-curious-a4',
  'origin-center transform-fill motion-safe:animate-eyes-curious-a5',
  'origin-center transform-fill motion-safe:animate-eyes-curious-b1',
  'origin-center transform-fill motion-safe:animate-eyes-curious-b2',
  'origin-center transform-fill motion-safe:animate-eyes-curious-b3',
  'origin-center transform-fill motion-safe:animate-eyes-curious-b4',
  'origin-center transform-fill motion-safe:animate-eyes-curious-b5',
  'origin-center transform-fill motion-safe:animate-eyes-curious-c1',
  'origin-center transform-fill motion-safe:animate-eyes-curious-c2',
  'origin-center transform-fill motion-safe:animate-eyes-curious-c3',
  'origin-center transform-fill motion-safe:animate-eyes-curious-c4',
  'origin-center transform-fill motion-safe:animate-eyes-curious-c5',
] as const;

/** O jeito de piscar, trabalhando ou perguntando. */
const BLINKS = [
  'origin-center transform-fill motion-safe:animate-blink-a',
  'origin-center transform-fill motion-safe:animate-blink-b',
  'origin-center transform-fill motion-safe:animate-blink-c',
  'origin-center transform-fill motion-safe:animate-blink-d',
] as const;

export interface AvatarProps {
  /** O ícone (um do Lucide, em kebab-case); sem ele, o robô. */
  readonly icon?: string | undefined;
  readonly color: Color;
  readonly size?: keyof typeof SIZES;
  /** Flutua devagar. */
  readonly floating?: boolean;
  /** O que o agente está fazendo: trabalhando ou perguntando, ele abre os olhos. */
  readonly state?: AvatarState | undefined;
  /** De quem é o jeito de mexer os olhos (o slug do agente); sem ele, sai do ícone e da cor. */
  readonly seed?: string | undefined;
}

/** Um número estável tirado do texto: o mesmo agente mexe os olhos sempre do mesmo jeito. */
function hashOf(seed: string): number {
  return Array.from(seed).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
}

/**
 * Os olhos de quem trabalha ou pergunta: os mesmos olhos ovais, da mesma largura. Trabalhando, a
 * pálpebra de cima desce e se inclina para o nariz (o topo do oval é reto, cortado na própria forma),
 * e eles leem, pensam, acham, se concentram e piscam; perguntando, abertos e inclinados, curiosos,
 * chamam a pessoa e piscam. Cada camada é um grupo próprio: o transform do CSS tomaria o lugar da
 * inclinação, que fica num grupo sem animação.
 */
function Eyes({ asking, seed }: { readonly asking: boolean; readonly seed: string }): ReactElement {
  const hash = hashOf(seed);
  if (!asking)
    return (
      <svg aria-hidden className="size-full" fill="currentColor" viewBox="0 0 28 28">
        <g className={STUDIES[hash % STUDIES.length]}>
          <g className={FOCUSES[Math.floor(hash / STUDIES.length) % FOCUSES.length]}>
            <g
              className={
                BLINKS[Math.floor(hash / (STUDIES.length * FOCUSES.length)) % BLINKS.length]
              }
            >
              <path d="M8.15 11.8A2.6 4 0 1 0 13 12.4Z" />
              <path d="M19.85 11.8A2.6 4 0 1 1 15 12.4Z" />
            </g>
          </g>
        </g>
      </svg>
    );
  return (
    <svg aria-hidden className="size-full" fill="currentColor" viewBox="0 0 28 28">
      <g transform="rotate(-14 14 14)">
        <g className={CURIOSITIES[Math.floor(hash / BLINKS.length) % CURIOSITIES.length]}>
          <g className={BLINKS[hash % BLINKS.length]}>
            <ellipse cx="10.5" cy="14.5" rx="2.6" ry="4" />
            <ellipse cx="17.5" cy="14.5" rx="2.6" ry="4" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** Dentro da moldura: os olhos, enquanto o agente trabalha ou pergunta; senão, o ícone dele. */
function Inside({
  icon,
  color,
  size,
  state,
  seed,
}: {
  readonly icon: string;
  readonly color: Color;
  readonly size: keyof typeof SIZES;
  readonly state: AvatarState;
  readonly seed: string | undefined;
}): ReactElement {
  if (state === 'working' || state === 'asking')
    return <Eyes asking={state === 'asking'} seed={seed ?? `${icon} ${color}`} />;
  return <Glyph name={icon} size={size} />;
}

/**
 * O rosto de um agente: parado, o ícone dele na cor dele; trabalhando ou perguntando, o ícone dá
 * lugar a dois olhos (e, perguntando, o anel de destaque chama a pessoa). Terminado sem ser visto,
 * um ponto verde no canto; dormindo, apagado. Decorativo. As animações respeitam quem pediu menos
 * movimento.
 */
export function Avatar({
  icon = 'bot',
  color,
  size = 'medium',
  floating = false,
  state = 'idle',
  seed,
}: AvatarProps): ReactElement {
  const { box, asking, dot } = SIZES[size];
  const outline = state === 'asking' ? asking : 'ring-1 ring-line-strong';
  return (
    <span
      aria-hidden
      className={`relative flex shrink-0 items-center justify-center bg-surface ${box} ${outline} ${TONES[color]}${FADES[state]}${floating ? ' motion-safe:animate-float' : ''}`}
      data-avatar={icon}
      data-state={state}
    >
      <Inside color={color} icon={icon} seed={seed} size={size} state={state} />
      {state === 'done' && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 rounded-full border-canvas bg-positive ${dot}`}
        />
      )}
    </span>
  );
}
