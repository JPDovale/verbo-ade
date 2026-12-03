import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** O que a pessoa mandou: à direita, num bloco destacado do fundo. */
  user: 'max-w-2xl self-end rounded-xl bg-surface px-3 py-2 text-text',
  /** O que o assistente respondeu: texto corrido. */
  assistant: 'text-text',
  /** O raciocínio do assistente: discreto, com um fio à esquerda. */
  reasoning: 'border-l border-line pl-3 text-faint italic',
  error: 'text-danger',
  /**
   * A fala de um agente numa conversa entre vários, num quadro só: o que ele disse (em Markdown) e,
   * dentro dele, os comandos, as imagens e o resto do que fez.
   */
  message: 'flex min-w-0 flex-col gap-2 rounded-xl bg-surface px-3 py-2 text-text',
} as const;

export interface BubbleProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** Uma mensagem de um chat, com as quebras de linha como vieram. */
export function Bubble({ children, variant }: BubbleProps): ReactElement {
  const breaks = variant === 'message' ? 'whitespace-normal' : 'whitespace-pre-wrap';
  return (
    <div className={`text-sm break-words select-text ${breaks} ${VARIANTS[variant]}`}>
      {children}
    </div>
  );
}
