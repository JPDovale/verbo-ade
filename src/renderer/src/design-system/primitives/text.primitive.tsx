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
  /**
   * O valor mais largo que este número pode ter (`100%`, `32.0/32.0 GB`): dentro de uma linha, em
   * algarismos da mesma largura, ele ocupa sempre a largura desse valor (ou a dele, se for mais largo),
   * sem encolher nem cortar; o que muda sozinho (a CPU de 9% a 12%) não empurra o que está ao lado. A
   * reserva não aparece nem é lida.
   */
  readonly widest?: string | undefined;
  /**
   * Com `widest`, o lado do número na caixa reservada: no fim, à direita (o padrão, depois de um
   * espaço, num painel), ou no começo, colado ao que vem antes (um rótulo, um ícone, na barra), com a
   * sobra depois dele.
   */
  readonly align?: keyof typeof SIDES | undefined;
}

const CLAMPS = { 2: 'line-clamp-2', 3: 'line-clamp-3', 4: 'line-clamp-4' } as const;
const SIDES = { start: 'text-left', end: 'text-right' } as const;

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

/**
 * Um número na largura do mais largo que ele pode ter, em algarismos da mesma largura: o mais largo
 * vai antes, oculto e sem altura, só para dar a largura; o valor vem embaixo, no lado pedido.
 */
function Reserved({
  children,
  size = 'body',
  tone = 'default',
  align = 'end',
  widest,
}: Omit<TextProps, 'widest'> & { readonly widest: string }): ReactElement {
  return (
    <span
      className={`inline-block shrink-0 ${SIDES[align]} whitespace-nowrap ${SIZES[size]} ${TONES[tone]} tabular-nums`}
    >
      <span aria-hidden="true" className="invisible block h-0 overflow-hidden">
        {widest}
      </span>
      {children}
    </span>
  );
}

/** O texto sem reserva de largura: um parágrafo, ou dentro de uma linha. */
function Plain({
  children,
  size = 'body',
  tone = 'default',
  inline = false,
  numeric = false,
  mono = false,
  lines,
  whole,
  tail,
}: Omit<TextProps, 'widest'>): ReactElement {
  const className = `${SIZES[size]} ${TONES[tone]}${numeric ? ' tabular-nums' : ''}${mono ? ' font-mono' : ''}`;
  if (inline)
    return (
      <Inline className={className} tail={tail} whole={whole}>
        {children}
      </Inline>
    );
  return <p className={lines ? `${className} ${CLAMPS[lines]}` : className}>{children}</p>;
}

/** Texto, nos tamanhos e tons do tema. */
export function Text({ widest, ...text }: TextProps): ReactElement {
  return widest === undefined ? <Plain {...text} /> : <Reserved {...text} widest={widest} />;
}
