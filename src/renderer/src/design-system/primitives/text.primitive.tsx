import type { ReactElement, ReactNode } from 'react';

const SIZES = {
  small: 'text-sm font-semibold',
  heading: 'text-lg font-bold',
  body: 'text-base font-semibold',
  title: 'px-3 py-4 text-center text-3xl font-bold max-md:text-xl',
} as const;
const TONES = {
  default: 'text-text',
  muted: 'text-muted',
  accent: 'bg-linear-315 from-accent-strong from-55% to-accent bg-clip-text text-transparent',
} as const;

export interface TextProps {
  readonly children: ReactNode;
  readonly size?: keyof typeof SIZES;
  readonly tone?: keyof typeof TONES;
  /** Dentro de outro texto (um trecho destacado), com o tamanho dele, em vez de um parágrafo. */
  readonly inline?: boolean;
}

/** Texto, nos tamanhos e tons do tema. */
export function Text({
  children,
  size = 'body',
  tone = 'default',
  inline = false,
}: TextProps): ReactElement {
  if (inline) return <span className={TONES[tone]}>{children}</span>;
  return <p className={`${SIZES[size]} ${TONES[tone]}`}>{children}</p>;
}
