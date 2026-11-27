import { useState, type ReactElement } from 'react';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { PanelComponent as RoomsPanel } from '../../rooms/components/panel.component';
import { usePreferences } from '../../appearance/hooks/use-preferences.hook';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import { ActivityBarComponent, type Section } from '../components/activity-bar.component';
import { TitleBarComponent } from '../components/title-bar.component';

/**
 * O app: a aparência, a barra de título e a barra de atividades direto no fundo da janela, e a seção
 * escolhida (Agentes, Salas ou Configurações) dentro do quadro arredondado que ocupa o resto.
 */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  const appearance = usePreferences();
  return (
    <Layout variant="window">
      <TitleBarComponent />
      <Layout variant="workspace">
        <ActivityBarComponent onSelect={setSection} section={section} />
        <Layout variant="frame">
          {section === 'agents' && <AgentsPanel />}
          {section === 'rooms' && <RoomsPanel />}
          {section === 'settings' && <SettingsPanel appearance={appearance} />}
        </Layout>
      </Layout>
    </Layout>
  );
}
