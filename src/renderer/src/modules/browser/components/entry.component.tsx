import type { ReactElement } from 'react';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { useWording } from '../hooks/use-wording.hook';

export interface EntryProps {
  /** A janela do navegador está aberta. */
  readonly active: boolean;
  readonly onOpen: () => void;
}

/** O navegador embutido na barra lateral: abre a janela dele. */
export function EntryComponent({ active, onOpen }: EntryProps): ReactElement {
  const wording = useWording();
  return <NavItem active={active} icon="browser" label={wording.browser} onPress={onOpen} />;
}
