import type { ReactElement } from 'react';

const SIZES = {
  icon: 'size-6',
  small: 'size-4',
  /** A marca em destaque (as boas-vindas). */
  hero: 'size-20',
  /** Uma imagem de um chat: inteira, até a largura da coluna. */
  preview: 'max-h-80 max-w-full rounded-lg object-contain',
  /** No visualizador: inteira, do tamanho que couber no palco. */
  fit: 'absolute inset-0 m-auto size-full object-contain py-4',
  /** A miniatura de uma imagem anexada, recortada num quadrado. */
  thumbnail: 'size-14 rounded-md border border-line object-cover',
} as const;

export interface ImageProps {
  readonly source: string;
  /** O que a imagem diz, para quem não a vê. */
  readonly description: string;
  readonly size: keyof typeof SIZES;
}

/** Uma imagem do app (a marca, um ícone), num dos tamanhos do tema. */
export function Image({ source, description, size }: ImageProps): ReactElement {
  return <img alt={description} className={SIZES[size]} draggable={false} src={source} />;
}
