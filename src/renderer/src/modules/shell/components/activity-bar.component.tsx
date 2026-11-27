import type { ReactElement } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/** As seções do app. */
export type Section = 'agents' | 'rooms' | 'settings';

export interface ActivityBarProps {
  readonly section: Section;
  readonly onSelect: (section: Section) => void;
}

/** A barra de atividades: as seções do app (Agentes, Salas) em cima, as configurações embaixo. */
export function ActivityBarComponent({ section, onSelect }: ActivityBarProps): ReactElement {
  const text = useText();
  return (
    <Bar orientation="vertical">
      <IconButton
        active={section === 'agents'}
        icon="agents"
        label={text.agents}
        onPress={() => onSelect('agents')}
      />
      <IconButton
        active={section === 'rooms'}
        icon="rooms"
        label={text.rooms}
        onPress={() => onSelect('rooms')}
      />
      <Spacer />
      <IconButton
        active={section === 'settings'}
        icon="settings"
        label={text.settings}
        onPress={() => onSelect('settings')}
      />
    </Bar>
  );
}
