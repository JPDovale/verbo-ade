import { useId, type ReactElement } from 'react';

/**
 * Os corpos, num quadro de 64 × 64: o contorno da estrela (as pontas saem arredondadas pelo traço
 * da mesma cor) e onde o rosto fica, em relação ao centro do quadro.
 */
const BODIES = {
  classic: {
    path: 'M32 11L39.9 24.1L54.8 27.6L44.8 39.2L46.1 54.4L32 48.5L17.9 54.4L19.2 39.2L9.2 27.6L24.1 24.1Z',
    face: 'translate(0 3)',
  },
  chubby: {
    path: 'M32 10L42 20.2L54.8 26.6L48.2 39.3L46.1 53.4L32 51L17.9 53.4L15.8 39.3L9.2 26.6L22 20.2Z',
    face: 'translate(0 2)',
  },
  pointy: {
    path: 'M32 9L39.3 24.9L56.7 27L43.9 38.9L47.3 56L32 47.5L16.7 56L20.1 38.9L7.3 27L24.7 24.9Z',
    face: 'translate(0 3)',
  },
  sparkle: {
    path: 'M32 6L41.9 22.1L58 32L41.9 41.9L32 58L22.1 41.9L6 32L22.1 22.1Z',
    face: 'translate(0 -1)',
  },
  twinkle: {
    path: 'M32 6L37 20L44 20L44 27L58 32L44 37L44 44L37 44L32 58L27 44L20 44L20 37L6 32L20 27L20 20L27 20Z',
    face: 'translate(0 -1)',
  },
  hexa: {
    path: 'M32 9L39.5 20L52.8 21L47 33L52.8 45L39.5 46L32 57L24.5 46L11.2 45L17 33L11.2 21L24.5 20Z',
    face: 'translate(0 0)',
  },
  hepta: {
    path: 'M32 9L38.7 19L50.8 18L47.1 29.6L55.4 38.3L44.1 42.7L42.4 54.6L32 48.5L21.6 54.6L19.9 42.7L8.6 38.3L16.9 29.6L13.2 18L25.3 19Z',
    face: 'translate(0 1)',
  },
  burst: {
    path: 'M32 9L39.1 15.9L49 16L49.1 25.9L56 33L49.1 40.1L49 50L39.1 50.1L32 57L24.9 50.1L15 50L14.9 40.1L8 33L14.9 25.9L15 16L24.9 15.9Z',
    face: 'translate(0 0)',
  },
  sun: {
    path: 'M32 7L37.3 12.2L44.5 10.3L46.5 17.5L53.7 19.5L51.8 26.7L57 32L51.8 37.3L53.7 44.5L46.5 46.5L44.5 53.7L37.3 51.8L32 57L26.7 51.8L19.5 53.7L17.5 46.5L10.3 44.5L12.2 37.3L7 32L12.2 26.7L10.3 19.5L17.5 17.5L19.5 10.3L26.7 12.2Z',
    face: 'translate(0 -1)',
  },
  flower: {
    path: 'M32 13A7.5 7.5 0 0 1 44.9 17.7A7.5 7.5 0 0 1 51.7 29.5A7.5 7.5 0 0 1 49.3 43A7.5 7.5 0 0 1 38.8 51.8A7.5 7.5 0 0 1 25.2 51.8A7.5 7.5 0 0 1 14.7 43A7.5 7.5 0 0 1 12.3 29.5A7.5 7.5 0 0 1 19.1 17.7A7.5 7.5 0 0 1 32 13Z',
    face: 'translate(0 -1)',
  },
} as const;

/* O corpo pinta o preenchimento e o traço da mesma cor: é o traço que arredonda as pontas. */
const COLORS = {
  red: 'fill-mascot-red stroke-mascot-red',
  coral: 'fill-mascot-coral stroke-mascot-coral',
  orange: 'fill-mascot-orange stroke-mascot-orange',
  amber: 'fill-mascot-amber stroke-mascot-amber',
  yellow: 'fill-mascot-yellow stroke-mascot-yellow',
  lime: 'fill-mascot-lime stroke-mascot-lime',
  green: 'fill-mascot-green stroke-mascot-green',
  mint: 'fill-mascot-mint stroke-mascot-mint',
  teal: 'fill-mascot-teal stroke-mascot-teal',
  cyan: 'fill-mascot-cyan stroke-mascot-cyan',
  sky: 'fill-mascot-sky stroke-mascot-sky',
  blue: 'fill-mascot-blue stroke-mascot-blue',
  indigo: 'fill-mascot-indigo stroke-mascot-indigo',
  violet: 'fill-mascot-violet stroke-mascot-violet',
  pink: 'fill-mascot-pink stroke-mascot-pink',
  rose: 'fill-mascot-rose stroke-mascot-rose',
} as const;

const SIZES = {
  /** Na marca de uma sala, junto dos outros. */
  mini: 'size-5',
  /** Numa linha (a barra lateral). */
  small: 'size-7',
  /** Uma escolha de formato. */
  medium: 'size-10',
  /** O mascote em destaque (a criação, a página do agente). */
  large: 'size-36',
} as const;

export interface MascotProps {
  /** O corpo (os mesmos formatos do schema do avatar). */
  readonly shape: keyof typeof BODIES;
  /** A cor (as mesmas do schema do avatar). */
  readonly color: keyof typeof COLORS;
  readonly size?: keyof typeof SIZES;
  /** Flutua devagar; parado, só pisca. */
  readonly floating?: boolean;
}

/**
 * O mascote de um agente: uma estrelinha de vidro sem fundo, no corpo e na cor dele (um reflexo no alto,
 * uma sombra embaixo e a borda clara dão o volume), só com dois olhos grandes que piscam e olham em volta. Decorativo. As animações respeitam quem pediu menos movimento.
 */
export function Mascot({
  shape,
  color,
  size = 'medium',
  floating = false,
}: MascotProps): ReactElement {
  const body = BODIES[shape];
  /* O recorte do vidro, com um id só deste mascote (o do React, sem os sinais que o url() não aceita). */
  const clip = `mascot-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      aria-hidden
      className={`shrink-0 overflow-visible ${SIZES[size]}${floating ? ' motion-safe:animate-float' : ''}`}
      data-mascot={shape}
      viewBox="0 0 64 64"
    >
      <defs>
        <clipPath id={clip}>
          <path d={body.path} />
        </clipPath>
      </defs>
      <path className={COLORS[color]} d={body.path} strokeLinejoin="round" strokeWidth={5} />
      <g clipPath={`url(#${clip})`}>
        <circle className="fill-mascot-ink opacity-10" cx="44" cy="48" r="24" />
        <ellipse
          className="fill-mascot-glint opacity-50"
          cx="24"
          cy="20"
          rx="13"
          ry="6"
          transform="rotate(-32 24 20)"
        />
        <circle className="fill-mascot-glint opacity-70" cx="40" cy="19" r="1.8" />
      </g>
      <path
        className="fill-none stroke-mascot-glint opacity-30"
        d={body.path}
        strokeLinejoin="round"
        strokeWidth={1.2}
      />
      <g transform={body.face}>
        <g className="motion-safe:animate-glance">
          <g className="origin-center transform-fill motion-safe:animate-blink">
            <ellipse className="fill-mascot-ink" cx="25" cy="32" rx="3.6" ry="5" />
            <ellipse className="fill-mascot-ink" cx="39" cy="32" rx="3.6" ry="5" />
          </g>
        </g>
      </g>
    </svg>
  );
}
