import { useState, type ReactElement } from 'react';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { usePreferences } from '../../appearance/hooks/use-preferences.hook';
import type { ChatsSlot } from '../../agents/hooks/use-chat-tiles.hook';
import { PanelComponent as ChatPanel } from '../../chats/components/panel.component';
import { SidebarComponent as ChatsSidebar } from '../../chats/components/sidebar.component';
import { useActivity } from '../../chats/hooks/use-activity.hook';
import { useLibrary as useChats } from '../../chats/hooks/use-library.hook';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import { ActivityBarComponent, type Section } from '../components/activity-bar.component';
import { TitleBarComponent } from '../components/title-bar.component';

/**
 * O app: a aparência, a barra de título e a barra de atividades direto no fundo da janela, e a seção
 * escolhida em quadros flutuantes que ocupam o resto (a barra lateral, que pode ser recolhida, e as
 * janelas): a de trabalho (os chats, os agentes e as salas, juntos) ou as Configurações. A de trabalho
 * é a de onde se trabalha: a pasta pessoal ou um projeto, com os chats, os agentes e as salas dele.
 */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  const [collapsed, setCollapsed] = useState(false);
  const [project, setProject] = useState<string | undefined>();
  const appearance = usePreferences();
  const activity = useActivity();
  const library = useChats(activity);
  const connect = (): void => setSection('settings');
  const chats: ChatsSlot = {
    renderSection: (opened, open, crew) => (
      <ChatsSidebar
        activity={activity}
        chats={
          library.state.status === 'ready'
            ? library.state.chats.filter((chat) => chat.project === project)
            : []
        }
        crew={crew}
        onOpen={open}
        opened={opened}
      />
    ),
    renderWindow: (tile, crew) => (
      <ChatPanel crew={crew} library={library} onConnect={connect} project={project} tile={tile} />
    ),
  };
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
          {section === 'agents' && (
            <AgentsPanel
              chats={chats}
              collapsed={collapsed}
              onConnect={connect}
              onProject={setProject}
              project={project}
            />
          )}
          {section === 'settings' && (
            <SettingsPanel appearance={appearance} collapsed={collapsed} />
          )}
        </Layout>
      </Layout>
    </Layout>
  );
}
