import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

const VARIANTS = {
  primary: 'bg-accent text-background hover:opacity-90',
  secondary: 'border border-border text-text hover:bg-surface-raised',
  danger: 'border border-border text-muted hover:border-danger hover:text-danger',
} as const;

export interface ButtonProps {
  readonly children: ReactNode;
  readonly onPress: () => void;
  readonly variant?: keyof typeof VARIANTS;
  readonly icon?: IconName;
  readonly disabled?: boolean;
}

/** Um botão com texto (e, se quiser, um ícone antes). */
export function Button({
  children,
  onPress,
  variant = 'secondary',
  icon,
  disabled = false,
}: ButtonProps): ReactElement {
  return (
    <button
      className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold transition disabled:opacity-40 ${VARIANTS[variant]}`}
      disabled={disabled}
      onClick={onPress}
      type="button"
    >
      {icon && <Icon name={icon} size="small" />}
      {children}
    </button>
  );
}
