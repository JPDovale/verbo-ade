import type { ReactElement, ReactNode } from 'react';

const SIZES = {
  small: 'text-xs',
  body: 'text-sm',
  heading: 'text-base font-medium',
  /** Um número em destaque (o valor de um indicador). */
  figure: 'text-2xl font-medium',
} as const;
const TONES = {
  default: 'text-text',
  muted: 'text-muted',
  faint: 'text-faint',
  danger: 'text-danger',
  /** Uma boa notícia (todos os evals passaram). */
  positive: 'text-positive',
} as const;

export interface TextProps {
  readonly children: ReactNode;
  readonly size?: keyof typeof SIZES;
  readonly tone?: keyof typeof TONES;
  /** Dentro de uma linha (um nome ao lado de um ícone), em vez de um parágrafo. */
  readonly inline?: boolean;
  /** Algarismos da mesma largura (datas e números que se alinham entre linhas). */
  readonly numeric?: boolean;
  /** Em fonte monoespaçada (um caminho, um comando). */
  readonly mono?: boolean;
  /** Um parágrafo cortado nessas linhas, com reticências (o começo do prompt de um agente). */
  readonly lines?: keyof typeof CLAMPS | undefined;
}

const CLAMPS = { 2: 'line-clamp-2', 3: 'line-clamp-3', 4: 'line-clamp-4' } as const;

/** Texto, nos tamanhos e tons do tema. */
export function Text({
  children,
  size = 'body',
  tone = 'default',
  inline = false,
  numeric = false,
  mono = false,
  lines,
}: TextProps): ReactElement {
  const className = `${SIZES[size]} ${TONES[tone]}${numeric ? ' tabular-nums' : ''}${mono ? ' font-mono' : ''}`;
  if (inline) return <span className={`min-w-0 truncate ${className}`}>{children}</span>;
  return <p className={lines ? `${className} ${CLAMPS[lines]}` : className}>{children}</p>;
}
