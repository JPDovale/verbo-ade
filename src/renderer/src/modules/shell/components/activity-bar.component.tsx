import type { ReactElement } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { EntryComponent as BrowserEntry } from '../../browser/components/entry.component';
import { useText } from '../../language/hooks/use-text.hook';
import { EntryComponent as AutomationsEntry } from '../../triggers/components/entry.component';

/** As seções do app. */
export type Section = 'agents' | 'settings';

export interface ActivityBarProps {
  readonly section: Section;
  readonly onSelect: (section: Section) => void;
  /** A barra lateral da seção está recolhida. */
  readonly collapsed: boolean;
  readonly onToggle: () => void;
  /** A janela do navegador embutido está aberta. */
  readonly browsing: boolean;
  /** Abre a janela do navegador embutido. */
  readonly onBrowse: () => void;
  /** A página das automações está aberta. */
  readonly automating: boolean;
  /** Abre a página das automações. */
  readonly onAutomate: () => void;
}

/**
 * A barra de atividades: em cima, o botão de recolher (ou mostrar) a barra lateral e as seções do app
 * (a de trabalho: chats, agentes e salas) com, embaixo dela, o navegador embutido e as automações;
 * no fim, as configurações.
 */
export function ActivityBarComponent({
  section,
  onSelect,
  collapsed,
  onToggle,
  browsing,
  onBrowse,
  automating,
  onAutomate,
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
        active={section === 'agents'}
        icon="agents"
        label={text.agents}
        onPress={() => onSelect('agents')}
      />
      <BrowserEntry active={browsing} onOpen={onBrowse} />
      <AutomationsEntry active={automating} onOpen={onAutomate} />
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
