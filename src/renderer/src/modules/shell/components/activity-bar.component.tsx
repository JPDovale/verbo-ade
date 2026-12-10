import type { ReactElement } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import type { IconName } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { EntryComponent as BrowserEntry } from '../../browser/components/entry.component';
import { useText } from '../../language/hooks/use-text.hook';
import { EntryComponent as AutomationsEntry } from '../../triggers/components/entry.component';

/** As seções do app. */
export type Section = 'agents' | 'settings';

/** Uma janela do projeto escolhido (os agentes e salas dele, os testes): abre ou mostra a aba dela. */
export interface ActivityTool {
  readonly icon: IconName;
  readonly label: string;
  /** A janela dela está aberta. */
  readonly active: boolean;
  readonly onPress: () => void;
}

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
  /** As janelas do projeto escolhido na faixa de contextos da barra de título (nenhuma, sem as passar). */
  readonly tools?: readonly ActivityTool[] | undefined;
}

/**
 * A barra de atividades: em cima, o botão de recolher (ou mostrar) a barra lateral e as seções do app
 * (a de trabalho: chats, agentes e salas) com, embaixo dela, as janelas do projeto escolhido (os
 * agentes e salas dele e, num projeto, os testes, as métricas e a fila de comandos), o navegador
 * embutido e as automações; no fim, as configurações.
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
  tools = [],
}: ActivityBarProps): ReactElement {
  const text = useText();
  return (
    <Bar orientation="vertical">
      <IconButton
        icon={collapsed ? 'reveal' : 'collapse'}
        label={collapsed ? text.revealSidebar : text.collapseSidebar}
        onPress={onToggle}
        shape="rail"
      />
      <IconButton
        active={section === 'agents'}
        icon="chats"
        label={text.conversations}
        onPress={() => onSelect('agents')}
        shape="rail"
      />
      {tools.map((tool) => (
        <IconButton {...tool} key={tool.label} shape="rail" />
      ))}
      <BrowserEntry active={browsing} onOpen={onBrowse} />
      <AutomationsEntry active={automating} onOpen={onAutomate} />
      <Spacer />
      <IconButton
        active={section === 'settings'}
        icon="settings"
        label={text.settings}
        onPress={() => onSelect('settings')}
        shape="rail"
      />
    </Bar>
  );
}
