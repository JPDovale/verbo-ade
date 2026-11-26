import type { ReactElement } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';

/** As seções do app. */
export type Section = 'agents' | 'settings';

export interface ActivityBarProps {
  readonly section: Section;
  readonly onSelect: (section: Section) => void;
}

/** A barra de atividades: as seções do app em cima, as configurações embaixo. */
export function ActivityBarComponent({ section, onSelect }: ActivityBarProps): ReactElement {
  return (
    <Bar orientation="vertical">
      <IconButton
        active={section === 'agents'}
        icon="agents"
        label="Agentes"
        onPress={() => onSelect('agents')}
      />
      <Spacer />
      <IconButton
        active={section === 'settings'}
        icon="settings"
        label="Configurações"
        onPress={() => onSelect('settings')}
      />
    </Bar>
  );
}
