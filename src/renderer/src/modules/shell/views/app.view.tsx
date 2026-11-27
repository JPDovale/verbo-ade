import { useState, type ReactElement } from 'react';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { usePreferences } from '../../appearance/hooks/use-preferences.hook';
import { PanelComponent as ChatsPanel } from '../../chats/components/panel.component';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import { ActivityBarComponent, type Section } from '../components/activity-bar.component';
import { TitleBarComponent } from '../components/title-bar.component';

/**
 * O app: a aparência, a barra de título e a barra de atividades direto no fundo da janela, e a seção
 * escolhida (Chats, Agentes ou Configurações) em quadros flutuantes que ocupam o resto: a barra lateral, que
 * pode ser recolhida, e as janelas.
 */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  const [collapsed, setCollapsed] = useState(false);
  const appearance = usePreferences();
  return (
    <Layout variant="window">
      <TitleBarComponent />
      <Layout variant="workspace">
        <ActivityBarComponent
          collapsed={collapsed}
          onSelect={setSection}
          onToggle={() => setCollapsed(!collapsed)}
          section={section}
        />
        <Layout variant="stage">
          {section === 'chats' && (
            <ChatsPanel collapsed={collapsed} onConnect={() => setSection('settings')} />
          )}
          {section === 'agents' && (
            <AgentsPanel collapsed={collapsed} onConnect={() => setSection('settings')} />
          )}
          {section === 'settings' && (
            <SettingsPanel appearance={appearance} collapsed={collapsed} />
          )}
        </Layout>
      </Layout>
    </Layout>
  );
}
