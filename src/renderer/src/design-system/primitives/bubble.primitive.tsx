import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** O que a pessoa mandou: à direita, num bloco destacado do fundo. */
  user: 'max-w-md self-end rounded-xl bg-surface px-3 py-2 text-text',
  /** O que o assistente respondeu: texto corrido. */
  assistant: 'text-text',
  /** O raciocínio do assistente: discreto, com um fio à esquerda. */
  reasoning: 'border-l border-line pl-3 text-faint italic',
  error: 'text-danger',
} as const;

export interface BubbleProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** Uma mensagem de um chat, com as quebras de linha como vieram. */
export function Bubble({ children, variant }: BubbleProps): ReactElement {
  return (
    <div className={`text-sm break-words whitespace-pre-wrap ${VARIANTS[variant]}`}>{children}</div>
  );
}
