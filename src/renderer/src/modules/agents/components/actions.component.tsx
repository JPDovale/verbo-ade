import type { ReactElement } from 'react';
import { NavAction } from '../../../design-system/primitives/nav-action.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { useWording } from '../../projects/hooks/use-wording.hook';

/** O topo da barra lateral: começar um chat no projeto escolhido (ou na pasta pessoal). */
export function ActionsComponent({ onNewChat }: { readonly onNewChat: () => void }): ReactElement {
  const wording = useWording();
  return (
    <NavSection level="block">
      <NavAction icon="add" label={wording.newChat} onPress={onNewChat} />
    </NavSection>
  );
}
