import { useState, type ReactElement } from 'react';
import { AsciiArt } from '../../../design-system/primitives/ascii-art.primitive';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { Wallpaper } from '../../../design-system/primitives/wallpaper.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { RunningComponent } from '../../agents/components/running.component';
import { usePreferences } from '../../appearance/hooks/use-preferences.hook';
import type { ChatsSlot } from '../../agents/hooks/use-chat-tiles.hook';
import { useDesk } from '../../agents/hooks/use-desk.hook';
import { useTools, type Tool } from '../../agents/hooks/use-tools.hook';
import { PanelComponent as ChatPanel } from '../../chats/components/panel.component';
import { ArchivedComponent } from '../../chats/components/archived.component';
import { FaceComponent } from '../../chats/components/face.component';
import { MarkComponent } from '../../chats/components/mark.component';
import { SidebarComponent as ChatsSidebar } from '../../chats/components/sidebar.component';
import { useActivity } from '../../chats/hooks/use-activity.hook';
import { useLibrary as useChats } from '../../chats/hooks/use-library.hook';
import { useOpener, type Target } from '../../chats/hooks/use-opener.hook';
import { useStatus, type Status } from '../../chats/hooks/use-status.hook';
import { useTask } from '../../chats/hooks/use-task.hook';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { SwitcherComponent } from '../../projects/components/switcher.component';
import { usePlace } from '../../projects/hooks/use-place.hook';
import { usePulls } from '../../projects/hooks/use-pulls.hook';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import {
  ActivityBarComponent,
  type ActivityTool,
  type Section,
} from '../components/activity-bar.component';
import { BootComponent } from '../components/boot.component';
import { StatusBarComponent } from '../components/status-bar.component';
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
 * As janelas do lugar escolhido na barra de atividades: cada uma acesa enquanto a aba dela está
 * aberta na seção de trabalho; pressionar leva a essa seção e abre (ou mostra) a aba.
 */
function activityOf(
  tools: readonly Tool[],
  desk: ReturnType<typeof useDesk>,
  working: boolean,
  reveal: () => void,
): ActivityTool[] {
  return tools.map(({ icon, label, context, open }) => ({
    icon,
    label,
    active: working && open,
    onPress: () => {
      reveal();
      desk.tiles.open(context);
    },
  }));
}

/**
 * Os chats, na barra lateral e nas janelas: os do lugar na barra (com o clique direito que dá as
 * ações da tarefa) e cada um na janela dele.
 */
function useChatsSlot(
  desk: ReturnType<typeof useDesk>,
  pulls: ReturnType<typeof usePulls>,
  connect: () => void,
): ChatsSlot {
  const activity = useActivity();
  const library = useChats();
  const listed = library.state.status === 'ready' ? library.state.chats : [];
  const statuses = useStatus();
  const statusOf = (chat: Chat): Status => statuses(chat).status;
  // O clique direito num chat da barra: as mesmas ações do cabeçalho da janela dele.
  const taskOf = useTask({ statusOf: statuses, library, closeChats: closerOf(desk) });
  // As faixas de um chat abrem numa janela ao lado: a execução dos testes (de uma rodada de evals ou
  // dos testes que o agente pediu) ou o sandbox que ele subiu.
  const { Provider: Opener } = useOpener();
  const openTarget = (target: Target): void => {
    if (target.kind === 'sandbox') return desk.tiles.open({ kind: 'sandbox', slug: target.id });
    const project = target.project ?? listed.find((chat) => chat.id === target.chat)?.project;
    if (project !== undefined) desk.tiles.open({ kind: 'test-run', slug: target.id, project });
  };
  return {
    loading: library.state.status === 'loading',
    renderSection: ({ folders, opened, open, crew, query }) => (
      <ChatsSidebar
        chats={listed.filter((chat) => folders.includes(chat.project))}
        crew={crew}
        onOpen={open}
        opened={opened}
        pulls={pulls}
        query={query}
        statusOf={statuses}
        taskOf={taskOf}
      />
    ),
    ...lookups(listed, statusOf),
    renderWindow: (tile, crew) => (
      <Opener value={openTarget}>
        <ChatPanel
          activity={activity}
          crew={crew}
          library={library}
          onConnect={connect}
          pulls={pulls}
          tile={tile}
        />
      </Opener>
    ),
  };
}

/**
 * O app: a aparência (com o fundo atrás de tudo, que o vidro das janelas deixa ver), a barra de título (com o seletor do projeto ao lado da marca) e a barra de
 * atividades direto no fundo da janela, e a seção escolhida em quadros flutuantes que ocupam o resto
 * (a barra lateral, que pode ser recolhida, e as janelas): a de trabalho (os chats, os agentes e as
 * salas, juntos) ou as Configurações. O seletor escolhe o lugar (a pasta pessoal ou um projeto
 * aberto): a barra lateral mostra só os chats dele, e a barra de atividades, as janelas dele. Na
 * primeira abertura neste aparelho, até o servidor dizer a aparência, a seção fica no esboço (as
 * outras já começam na aparência guardada).
 */
export function AppView(): ReactElement {
  const [section, setSection] = useState<Section>('agents');
  const [collapsed, setCollapsed] = useState(false);
  const appearance = usePreferences();
  const pulls = usePulls(section === 'agents');
  const desk = useDesk();
  const place = usePlace();
  // Sair da seção desfaz as criações abertas: o rascunho delas não sobrevive a ela.
  const select = (next: Section): void => {
    if (next !== 'agents')
      desk.tiles.discard(({ kind }) => kind === 'new-agent' || kind === 'new-room');
    setSection(next);
  };
  const connect = (): void => select('settings');
  const work = (): void => setSection('agents');
  // O navegador e as automações: abertos numa aba da área de trabalho, e o atalho que os mostra.
  const showing = (kind: 'browser' | 'automations'): boolean =>
    section === 'agents' && desk.tiles.tabs.some((tab) => tab.context.kind === kind);
  const reveal = (kind: 'browser' | 'automations'): void => {
    work();
    desk.tiles.open({ kind });
  };
  const tools = activityOf(useTools(place.group, desk.tiles), desk, section === 'agents', work);
  const chats = useChatsSlot(desk, pulls, connect);
  return (
    <Layout variant="window">
      <TitleBarComponent place={<SwitcherComponent place={place} />} />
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
          tools={tools}
        />
        <Layout variant="stage">
          {!appearance.settled && <BootComponent collapsed={collapsed} />}
          {appearance.settled && section === 'agents' && (
            <AgentsPanel
              chats={chats}
              collapsed={collapsed}
              desk={desk}
              onConnect={connect}
              place={place}
            />
          )}
          {appearance.settled && section === 'settings' && (
            <SettingsPanel appearance={appearance} collapsed={collapsed} />
          )}
        </Layout>
      </Layout>
      <StatusBarComponent>
        <RunningComponent
          chats={chats}
          group={place.group}
          onOpen={(context) => {
            work();
            desk.tiles.open(context);
          }}
        />
      </StatusBarComponent>
      {appearance.backdrop === 'ascii' && <AsciiArt />}
      {appearance.wallpaper !== undefined && <Wallpaper source={appearance.wallpaper} />}
    </Layout>
  );
}
