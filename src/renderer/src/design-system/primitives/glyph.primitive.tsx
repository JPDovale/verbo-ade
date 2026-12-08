import { icons, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';

/** Os desenhos do Lucide pelo nome do componente (`GitPullRequest`). */
const DRAWINGS: Readonly<Record<string, LucideIcon>> = icons;

/** O nome do componente de um ícone salvo: `git-pull-request` vira `GitPullRequest`. */
function pascalOf(name: string): string {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/** As cores de um agente (as mesmas do schema do avatar). */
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

/** Os tamanhos, com os nomes dos do rosto de um agente (o ícone vai dentro dele) e o de uma opção. */
const SIZES = {
  mini: 'size-3',
  small: 'size-4',
  medium: 'size-5',
  /** Numa escolha (um quadrado clicável). */
  option: 'size-6',
  /** No rosto em destaque da edição de um agente. */
  face: 'size-11',
  large: 'size-18',
} as const;

export interface GlyphProps {
  /** O nome do ícone do Lucide em kebab-case; um que não existe vira o robô. */
  readonly name: string;
  /** A cor de um agente; sem ela, a do texto em volta. */
  readonly color?: keyof typeof COLORS | undefined;
  readonly size?: keyof typeof SIZES;
}

/** O ícone de um agente (um do Lucide, pelo nome), em traço, na cor dele. Decorativo. */
export function Glyph({ name, color, size = 'medium' }: GlyphProps): ReactElement {
  const Drawing = DRAWINGS[pascalOf(name)] ?? DRAWINGS['Bot'];
  const tone = color === undefined ? '' : ` ${COLORS[color]}`;
  if (Drawing === undefined) return <span aria-hidden className={`shrink-0 ${SIZES[size]}`} />;
  return (
    <Drawing
      aria-hidden
      className={`shrink-0${tone} ${SIZES[size]}`}
      data-glyph={name}
      strokeWidth={2}
    />
  );
}
