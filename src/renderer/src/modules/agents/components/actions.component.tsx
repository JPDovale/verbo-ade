import type { ReactElement } from 'react';
import { NavAction } from '../../../design-system/primitives/nav-action.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { useWording } from '../../projects/hooks/use-wording.hook';

/**
 * O topo da barra lateral: abrir um projeto, uma pasta do sistema em que os agentes vão trabalhar.
 */
export function ActionsComponent({
  onNewProject,
}: {
  readonly onNewProject: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <NavSection level="block">
      <NavAction icon="add" label={wording.newProject} onPress={onNewProject} />
    </NavSection>
  );
}
