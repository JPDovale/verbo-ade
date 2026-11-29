import type { ReactElement } from 'react';
import type { IconName } from './icon.primitive';
import { NavItem } from './nav-item.primitive';

export interface NavActionProps {
  readonly icon: IconName;
  readonly label: string;
  readonly onPress: () => void;
}

/** Uma ação no topo da barra lateral (abrir um projeto), do tamanho dos outros itens. */
export function NavAction({ icon, label, onPress }: NavActionProps): ReactElement {
  return <NavItem active={false} icon={icon} label={label} onPress={onPress} />;
}
