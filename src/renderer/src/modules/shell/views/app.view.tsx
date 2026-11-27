import { useState, type ReactElement } from 'react';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { useTheme } from '../../appearance/hooks/use-theme.hook';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import { ActivityBarComponent, type Section } from '../components/activity-bar.component';
import { TitleBarComponent } from '../components/title-bar.component';

/** O app: o tema, a barra de título, a barra de atividades e a seção escolhida. */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  const { theme, choose } = useTheme();
  return (
    <Layout variant="window">
      <TitleBarComponent />
      <Layout variant="workspace">
        <ActivityBarComponent onSelect={setSection} section={section} />
        {section === 'agents' ? <AgentsPanel /> : <SettingsPanel onTheme={choose} theme={theme} />}
      </Layout>
    </Layout>
  );
}
