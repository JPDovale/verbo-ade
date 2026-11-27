import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

const VARIANTS = {
  primary: 'bg-accent text-chrome hover:brightness-110',
  secondary: 'border border-line text-text hover:bg-surface',
  quiet: 'text-muted hover:text-text',
} as const;

export interface ButtonProps {
  readonly children: ReactNode;
  readonly onPress: () => void;
  readonly variant?: keyof typeof VARIANTS;
  readonly icon?: IconName;
  readonly disabled?: boolean;
}

/** Um botão com texto curto (e, se quiser, um ícone antes). */
export function Button({
  children,
  onPress,
  variant = 'secondary',
  icon,
  disabled = false,
}: ButtonProps): ReactElement {
  return (
    <button
      className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40 ${VARIANTS[variant]}`}
      disabled={disabled}
      onClick={onPress}
      type="button"
    >
      {icon && <Icon name={icon} size="small" />}
      {children}
    </button>
  );
}
