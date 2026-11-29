import type { ReactElement, ReactNode } from 'react';

export interface SpeechProps {
  /** O rosto de quem fala, à esquerda. */
  readonly avatar: ReactNode;
  readonly name: string;
  /** Ao lado do nome, discreto: a branch. */
  readonly detail?: string | undefined;
  /** Na linha do nome, à direita dele (parar quem está trabalhando). */
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

/**
 * A fala de alguém numa conversa entre vários: o rosto à esquerda e, na coluna ao lado, o nome e o
 * que ele fez ou disse.
 */
export function Speech({ avatar, name, detail, action, children }: SpeechProps): ReactElement {
  return (
    <article aria-label={detail ? `${name} ${detail}` : name} className="flex min-w-0 gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center">{avatar}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex h-7 min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-text">{name}</span>
          {detail && <span className="truncate text-xs text-faint">{detail}</span>}
          {action}
        </div>
        <div className="flex min-w-0 flex-col gap-2">{children}</div>
      </div>
    </article>
  );
}
