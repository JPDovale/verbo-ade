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
  /**
   * Dentro de uma linha e cortado, o texto inteiro aparece ao passar o mouse (um nome, uma branch, um
   * comando). Só quando o que se mostra é um texto.
   */
  readonly whole?: boolean | undefined;
  /**
   * Dentro de uma linha, cortado pelo começo: o fim fica à vista (a pasta de um caminho). Cabendo, fica
   * à esquerda, como os outros.
   */
  readonly tail?: boolean | undefined;
}

const CLAMPS = { 2: 'line-clamp-2', 3: 'line-clamp-3', 4: 'line-clamp-4' } as const;

/**
 * O texto dentro de uma linha, cortado: inteiro ao passar o mouse, se pedido; pelo começo, com o fim
 * à vista, se pedido.
 */
function Inline({
  children,
  className,
  whole,
  tail,
}: Pick<TextProps, 'children' | 'whole' | 'tail'> & { readonly className: string }): ReactElement {
  const title = whole === true && typeof children === 'string' ? children : undefined;
  // Da direita para a esquerda, o que não cabe sai pelo começo; o texto dentro segue na ordem dele.
  if (tail === true)
    return (
      <span className={`block min-w-0 truncate text-left ${className}`} dir="rtl" title={title}>
        <bdi>{children}</bdi>
      </span>
    );
  return (
    <span className={`min-w-0 truncate ${className}`} title={title}>
      {children}
    </span>
  );
}

/** Texto, nos tamanhos e tons do tema. */
export function Text({
  children,
  size = 'body',
  tone = 'default',
  inline = false,
  numeric = false,
  mono = false,
  lines,
  whole,
  tail,
}: TextProps): ReactElement {
  const className = `${SIZES[size]} ${TONES[tone]}${numeric ? ' tabular-nums' : ''}${mono ? ' font-mono' : ''}`;
  if (inline)
    return (
      <Inline className={className} tail={tail} whole={whole}>
        {children}
      </Inline>
    );
  return <p className={lines ? `${className} ${CLAMPS[lines]}` : className}>{children}</p>;
}
