import { useState, type ReactElement } from 'react';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import { ActivityBarComponent, type Section } from '../components/activity-bar.component';
import { TitleBarComponent } from '../components/title-bar.component';

/** O app: a barra de título, a barra de atividades e a seção escolhida. */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  return (
    <Layout variant="window">
      <TitleBarComponent />
      <Layout variant="workspace">
        <ActivityBarComponent onSelect={setSection} section={section} />
        <Panel>{section === 'agents' ? <AgentsPanel /> : <SettingsPanel />}</Panel>
      </Layout>
    </Layout>
  );
}
