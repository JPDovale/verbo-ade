import type { ReactElement, ReactNode } from 'react';

const TONES = {
  neutral: 'border-border text-muted',
  success: 'border-success text-success',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
} as const;

export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: keyof typeof TONES;
}

/** Uma etiqueta curta: um estado, um provedor. */
export function Badge({ children, tone = 'neutral' }: BadgeProps): ReactElement {
  return (
    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
