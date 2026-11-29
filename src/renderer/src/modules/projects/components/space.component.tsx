import type { ReactElement } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { useOpened } from '../hooks/use-opened.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Onde o que está sendo criado vai existir: a pasta pessoal ou um projeto aberto.
 */
export function SpaceComponent({
  place,
  onChoose,
}: {
  /** A pasta escolhida; sem ela, a pasta pessoal. */
  readonly place: string | undefined;
  readonly onChoose: (place: string | undefined) => void;
}): ReactElement {
  const wording = useWording();
  const projects = useOpened();
  const listed = projects.state.status === 'ready' ? projects.state.projects : [];
  const current = listed.find((project) => project.path === place);
  return (
    <Dropdown
      items={[
        { id: '', content: wording.personal },
        ...listed.map((project) => ({ id: project.path, content: project.name })),
      ]}
      label={wording.space}
      onChoose={(id) => onChoose(id === '' ? undefined : id)}
      selected={place ?? ''}
      value={current?.name ?? wording.personal}
      variant="header"
    />
  );
}
