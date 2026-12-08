import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** O que a pessoa mandou: à direita, num bloco destacado do fundo. */
  user: 'max-w-2xl self-end rounded-xl bg-surface px-3 py-2 text-text',
  /** O que o assistente respondeu: texto corrido. */
  assistant: 'text-text',
  error: 'text-danger',
  /**
   * A fala de um agente numa conversa entre vários, num quadro só: o que ele disse (em Markdown) e,
   * dentro dele, os comandos, as imagens e o resto do que fez.
   */
  message: 'flex min-w-0 flex-col gap-2 rounded-xl bg-surface px-3 py-2 text-text',
  /**
   * Um bloco de quem fala com um fio em volta (um pedido à pessoa): aparece igual dentro do quadro
   * dele, numa sala, e solto, num chat sozinho.
   */
  boxed:
    'flex min-w-0 flex-col gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5 text-text',
} as const;

export interface BubbleProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** Uma mensagem de um chat, com as quebras de linha como vieram. */
export function Bubble({ children, variant }: BubbleProps): ReactElement {
  const breaks =
    variant === 'message' || variant === 'boxed' ? 'whitespace-normal' : 'whitespace-pre-wrap';
  return (
    <div className={`text-sm break-words select-text ${breaks} ${VARIANTS[variant]}`}>
      {children}
    </div>
  );
}
