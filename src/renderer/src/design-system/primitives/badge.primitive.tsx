import type { ReactElement, ReactNode } from 'react';

const TONES = {
  neutral: 'border-line text-muted',
  positive: 'border-positive text-positive',
  warning: 'border-accent text-accent',
  danger: 'border-danger text-danger',
} as const;

export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: keyof typeof TONES;
}

/** Uma etiqueta curta: um estado, um provedor. */
export function Badge({ children, tone = 'neutral' }: BadgeProps): ReactElement {
  return (
    <span className={`shrink-0 rounded border px-1.5 text-xs leading-5 ${TONES[tone]}`}>
      {children}
    </span>
  );
}
