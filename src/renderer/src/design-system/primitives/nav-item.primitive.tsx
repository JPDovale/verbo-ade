import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

export interface NavItemProps {
  readonly icon?: IconName;
  /** Um desenho no lugar do ícone (o avatar de um agente). */
  readonly leading?: ReactNode;
  /** Um texto discreto à direita do nome (o codinome de um agente). */
  readonly detail?: string | undefined;
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}

/** Uma página de uma Sidebar: o ícone (ou um desenho) e o nome; a aberta fica destacada. */
export function NavItem({
  icon,
  leading,
  detail,
  label,
  active,
  onPress,
}: NavItemProps): ReactElement {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={`flex h-11 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors ${active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}`}
      onClick={onPress}
      type="button"
    >
      {leading ?? (icon && <Icon name={icon} size="small" />)}
      {label}
      {detail && <span className="ml-auto truncate text-xs text-faint">{detail}</span>}
    </button>
  );
}
