import type { ReactElement } from 'react';
import { PackArt, type PackState } from './pack-art.primitive';

/* A cor do mascote é a cor do texto dele: tudo que é luz pinta com currentColor. */
const COLORS = {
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

/** Os formatos do avatar (os mesmos do schema): o que cada pacote desenha diferente. */
type Shape =
  | 'classic'
  | 'chubby'
  | 'pointy'
  | 'sparkle'
  | 'twinkle'
  | 'hexa'
  | 'hepta'
  | 'burst'
  | 'sun'
  | 'flower';

export interface MascotProps {
  /** O formato (os mesmos do schema do avatar). */
  readonly shape: Shape;
  /** A cor (as mesmas do schema do avatar). */
  readonly color: keyof typeof COLORS;
  readonly size?: keyof typeof SIZES;
  /** Flutua devagar. */
  readonly floating?: boolean;
  /** O que o agente está fazendo: o desenho mostra. */
  readonly state?: PackState | undefined;
  /** De quem é o jeito de piscar e olhar (o slug do agente); sem ele, sai do formato e da cor. */
  readonly seed?: string | undefined;
}

/**
 * O mascote de um agente, desenhado pelo pacote de ícones em uso, na cor e no formato dele; cada
 * agente pisca e olha no próprio ritmo. Decorativo. As animações respeitam quem pediu menos movimento.
 */
export function Mascot({
  shape,
  color,
  size = 'medium',
  floating = false,
  state = 'idle',
  seed,
}: MascotProps): ReactElement {
  return (
    <svg
      aria-hidden
      className={`shrink-0 overflow-visible ${COLORS[color]} ${SIZES[size]}${floating ? ' motion-safe:animate-float' : ''}`}
      data-mascot={shape}
      data-state={state}
      viewBox="0 0 64 64"
    >
      <PackArt
        detail={size !== 'mini'}
        seed={seed ?? `${shape} ${color}`}
        shape={shape}
        state={state}
        subject="agent"
      />
    </svg>
  );
}
