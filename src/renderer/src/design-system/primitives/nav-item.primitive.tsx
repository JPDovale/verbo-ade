import type { ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

export interface NavItemProps {
  readonly icon: IconName;
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}

/** Uma página de uma Sidebar: o ícone e o nome; a aberta fica destacada. */
export function NavItem({ icon, label, active, onPress }: NavItemProps): ReactElement {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={`flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors ${active ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}`}
      onClick={onPress}
      type="button"
    >
      <Icon name={icon} size="small" />
      {label}
    </button>
  );
}
