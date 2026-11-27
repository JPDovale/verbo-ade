import type { ReactElement } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/** As seções do app. */
export type Section = 'chats' | 'agents' | 'settings';

export interface ActivityBarProps {
  readonly section: Section;
  readonly onSelect: (section: Section) => void;
  /** A barra lateral da seção está recolhida. */
  readonly collapsed: boolean;
  readonly onToggle: () => void;
}

/**
 * A barra de atividades: em cima, o botão de recolher (ou mostrar) a barra lateral e as seções do app
 * (Chats, depois Agentes); embaixo, as configurações.
 */
export function ActivityBarComponent({
  section,
  onSelect,
  collapsed,
  onToggle,
}: ActivityBarProps): ReactElement {
  const text = useText();
  return (
    <Bar orientation="vertical">
      <IconButton
        icon={collapsed ? 'reveal' : 'collapse'}
        label={collapsed ? text.revealSidebar : text.collapseSidebar}
        onPress={onToggle}
      />
      <IconButton
        active={section === 'chats'}
        icon="chats"
        label={text.chats}
        onPress={() => onSelect('chats')}
      />
      <IconButton
        active={section === 'agents'}
        icon="agents"
        label={text.agents}
        onPress={() => onSelect('agents')}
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
