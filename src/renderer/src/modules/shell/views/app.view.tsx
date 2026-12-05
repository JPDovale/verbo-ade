import { useState, type ReactElement } from 'react';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { PackArt } from '../../../design-system/primitives/pack-art.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { useIconPacks } from '../../appearance/hooks/use-icon-packs.hook';
import { usePreferences } from '../../appearance/hooks/use-preferences.hook';
import type { ChatsSlot } from '../../agents/hooks/use-chat-tiles.hook';
import { useDesk } from '../../agents/hooks/use-desk.hook';
import { PanelComponent as ChatPanel } from '../../chats/components/panel.component';
import { ArchivedComponent } from '../../chats/components/archived.component';
import { FaceComponent } from '../../chats/components/face.component';
import { MarkComponent } from '../../chats/components/mark.component';
import { SidebarComponent as ChatsSidebar } from '../../chats/components/sidebar.component';
import { useActivity } from '../../chats/hooks/use-activity.hook';
import { useLibrary as useChats } from '../../chats/hooks/use-library.hook';
import { useStatus, type Status } from '../../chats/hooks/use-status.hook';
import { useTask } from '../../chats/hooks/use-task.hook';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { usePulls } from '../../projects/hooks/use-pulls.hook';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import { ActivityBarComponent, type Section } from '../components/activity-bar.component';
import { BootComponent } from '../components/boot.component';
import { TitleBarComponent } from '../components/title-bar.component';

/**
 * O que os chats dão às abas, à galeria e à fila de testes: as arquivadas, o sinal do estado, o título
 * e o rosto de cada um.
 */
function lookups(
  listed: readonly Chat[],
  statusOf: (chat: Chat) => Status,
): Pick<ChatsSlot, 'renderArchived' | 'renderMark' | 'titleOf' | 'renderFace'> {
  return {
    renderArchived: ({ folders, crew, open }) => (
      <ArchivedComponent chats={listed} crew={crew} folders={folders} onOpen={open} />
    ),
    renderMark: (id) => {
      const chat = listed.find((one) => one.id === id);
      return chat && <MarkComponent status={statusOf(chat)} />;
    },
    titleOf: (id) => listed.find((chat) => chat.id === id)?.title.trim() || undefined,
    renderFace: (id, crew) => {
      const chat = listed.find((one) => one.id === id);
      return chat && <FaceComponent chat={chat} crew={crew} size="small" />;
    },
  };
}

/** Fecha as abas que mostram os chats dados (a tarefa deles saiu da tela). */
function closerOf(desk: ReturnType<typeof useDesk>): (ids: readonly string[]) => void {
  return (ids) =>
    desk.tiles.discard((context) => context.kind === 'chat' && ids.includes(context.slug));
}

/**
 * O app: a aparência, a barra de título e a barra de atividades direto no fundo da janela, e a seção
 * escolhida em quadros flutuantes que ocupam o resto (a barra lateral, que pode ser recolhida, e as
 * janelas): a de trabalho (os chats, os agentes e as salas, juntos) ou as Configurações. Na de
 * trabalho, a barra lateral é dividida pela pasta pessoal e pelos projetos abertos, cada um com os
 * chats, os agentes e as salas dele. Na primeira abertura neste aparelho, até o servidor dizer a
 * aparência, a seção fica no esboço (as outras já começam na aparência guardada).
 */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  const [collapsed, setCollapsed] = useState(false);
  const appearance = usePreferences();
  const pack = useIconPacks().find(({ id }) => id === appearance.icons);
  const activity = useActivity();
  const library = useChats();
  const pulls = usePulls(section === 'agents');
  const desk = useDesk();
  // Sair da seção desfaz as criações abertas: o rascunho delas não sobrevive a ela.
  const select = (next: Section): void => {
    if (next !== 'agents')
      desk.tiles.discard(({ kind }) => kind === 'new-agent' || kind === 'new-room');
    setSection(next);
  };
  const connect = (): void => select('settings');
  // O navegador e as automações: abertos numa aba da área de trabalho, e o atalho que os mostra.
  const showing = (kind: 'browser' | 'automations'): boolean =>
    section === 'agents' && desk.tiles.tabs.some((tab) => tab.context.kind === kind);
  const reveal = (kind: 'browser' | 'automations'): void => {
    setSection('agents');
    desk.tiles.open({ kind });
  };
  const listed = library.state.status === 'ready' ? library.state.chats : [];
  const statuses = useStatus();
  const statusOf = (chat: Chat): Status => statuses(chat).status;
  // O clique direito num chat da barra: as mesmas ações do cabeçalho da janela dele.
  const taskOf = useTask({ statusOf: statuses, library, closeChats: closerOf(desk) });
  const chats: ChatsSlot = {
    loading: library.state.status === 'loading',
    renderSection: ({ folders, opened, open, crew }) => (
      <ChatsSidebar
        chats={listed.filter((chat) => folders.includes(chat.project))}
        crew={crew}
        onOpen={open}
        opened={opened}
        pulls={pulls}
        statusOf={statuses}
        taskOf={taskOf}
      />
    ),
    ...lookups(listed, statusOf),
    renderWindow: (tile, crew) => (
      <ChatPanel
        activity={activity}
        crew={crew}
        library={library}
        onConnect={connect}
        pulls={pulls}
        tile={tile}
      />
    ),
  };
  return (
    <PackArt source={pack?.source}>
      <Layout variant="window">
        <TitleBarComponent />
        <Layout variant="workspace">
          <ActivityBarComponent
            automating={showing('automations')}
            browsing={showing('browser')}
            onAutomate={() => reveal('automations')}
            onBrowse={() => reveal('browser')}
            collapsed={collapsed}
            onSelect={select}
            onToggle={() => setCollapsed(!collapsed)}
            section={section}
          />
          <Layout variant="stage">
            {!appearance.settled && <BootComponent collapsed={collapsed} />}
            {appearance.settled && section === 'agents' && (
              <AgentsPanel chats={chats} collapsed={collapsed} desk={desk} onConnect={connect} />
            )}
            {appearance.settled && section === 'settings' && (
              <SettingsPanel appearance={appearance} collapsed={collapsed} />
            )}
          </Layout>
        </Layout>
      </Layout>
    </PackArt>
  );
}
