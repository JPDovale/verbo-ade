import { useState, type ReactElement, type ReactNode } from 'react';
import { AsciiArt } from '../../../design-system/primitives/ascii-art.primitive';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { Wallpaper } from '../../../design-system/primitives/wallpaper.primitive';
import { LOCAL_MACHINE, SYNC_BLOCKING } from '../../../../../shared/schemas/remote.schema';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { Sketch } from '../../../design-system/primitives/sketch.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { PanelComponent as AgentsPanel } from '../../agents/components/panel.component';
import { RunningComponent } from '../../agents/components/running.component';
import { usePreferences, type PreferencesState } from '../../appearance/hooks/use-preferences.hook';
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
import type { Chat, ChatAttention } from '../../../../../shared/schemas/chat.schema';
import { DownComponent } from '../../machines/components/down.component';
import { useFleet, type Fleet, type Machine } from '../../machines/hooks/use-fleet.hook';
import { useMarks, type Marks } from '../../machines/hooks/use-marks.hook';
import {
  ContextsComponent,
  type ContextsProps,
} from '../../projects/components/contexts.component';
import { PickerComponent } from '../../projects/components/picker.component';
import { useContexts } from '../../projects/hooks/use-contexts.hook';
import { useElsewhere } from '../../projects/hooks/use-elsewhere.hook';
import { usePicker } from '../../projects/hooks/use-picker.hook';
import { usePicking, type Picking } from '../../projects/hooks/use-picking.hook';
import { usePlace } from '../../projects/hooks/use-place.hook';
import { PanelComponent as SettingsPanel } from '../../settings/components/panel.component';
import {
  ActivityBarComponent,
  type ActivityTool,
  type Section,
} from '../components/activity-bar.component';
import { BootComponent } from '../components/boot.component';
import { MachinesComponent } from '../components/machines.component';
import { StatusBarComponent } from '../components/status-bar.component';
import { TitleBarComponent } from '../components/title-bar.component';
import { useFit, type Fitting } from '../hooks/use-fit.hook';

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

/** O sinal de um estado que espera a pessoa (o mesmo dos chats), se algum. */
function signOf(status: ChatAttention | undefined): ReactNode {
  return status && <MarkComponent status={status} />;
}

/**
 * Os sinais da faixa, do que espera a pessoa em cada máquina, como o processo principal apura (a em
 * foco também): o de cada contexto da máquina em foco, o de cada contexto das outras e o de cada
 * máquina, todos com o sinal dos chats.
 */
function signsOf(
  marks: Marks,
  focused: string,
): Pick<ContextsProps, 'markOf' | 'markOn' | 'machineMarkOf'> {
  return {
    markOf: (key) => signOf(marks.context(focused, key)),
    markOn: (machine, key) => signOf(marks.context(machine, key)),
    machineMarkOf: (machine) => signOf(marks.machine(machine)),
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
function useChatsSlot(desk: ReturnType<typeof useDesk>, connect: () => void): ChatsSlot {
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
          tile={tile}
        />
      </Opener>
    ),
  };
}

interface WorkProps {
  /** As máquinas desta interface; a em foco é a desta árvore. */
  readonly machines: Fleet;
  readonly appearance: PreferencesState;
  /** A barra lateral está recolhida (vale para todas as máquinas: é do aparelho). */
  readonly collapsed: boolean;
  readonly onToggle: () => void;
}

interface ArrivalProps {
  /**
   * A árvore nasceu de uma troca de máquina: os quadros que já estão na mesa dela nascem parados (só
   * reaparecem), e os que a pessoa abrir depois entram como sempre.
   */
  readonly arrived: boolean;
}

interface FittingProps {
  /**
   * O encolhimento dos quadros das máquinas na barra de status, da casca (que não remonta): a barra
   * que nasce de novo na troca de máquina já nasce no passo de antes.
   */
  readonly fitting: Fitting;
}

/**
 * O contexto escolhido, as mesas de janelas de cada contexto (a do escolhido aparece) e a faixa de
 * contextos da barra de título, com o sinal de cada um e, com máquinas remotas, um grupo por máquina.
 */
function useWorkplace(
  machines: Fleet,
  onManage: () => void,
): {
  readonly place: ReturnType<typeof usePlace>;
  readonly desk: ReturnType<typeof useDesk>;
  readonly strip: ReactNode;
} {
  const machine = machines.focused ?? LOCAL_MACHINE;
  const { entry } = machines;
  // Chegar pedindo as Configurações não é assunto do lugar: ele começa no contexto guardado.
  const place = usePlace({ machine, entry: entry?.kind === 'manage' ? undefined : entry });
  const contexts = useContexts(place);
  const library = useChats();
  const desk = useDesk(
    place.key,
    {
      contexts,
      chats: library.state.status === 'ready' ? library.state.chats : undefined,
      sandboxes: place.sandboxes,
    },
    machine,
  );
  const signs = signsOf(useMarks(), machine);
  return {
    place,
    desk,
    strip: (
      <ContextsComponent
        {...signs}
        browsing={desk.browsing}
        contexts={contexts}
        machines={machines}
        onManage={onManage}
        place={place}
      />
    ),
  };
}

/** O pedido de abrir as Configurações na página das máquinas. */
interface Asked {
  readonly page: 'machines';
}

/**
 * A seção à mostra e, nas Configurações, a página pedida de fora (a das máquinas). Quem chega pedindo
 * as máquinas (`managing`: o atalho do aviso de uma máquina sem conexão) já começa nelas.
 */
function useSection(managing: boolean): {
  readonly section: Section;
  readonly asked: Asked | undefined;
  readonly setSection: (section: Section) => void;
  readonly manage: () => void;
} {
  const [section, setSection] = useState<Section>(managing ? 'settings' : 'agents');
  const [asked, setAsked] = useState<Asked | undefined>(() =>
    managing ? { page: 'machines' } : undefined,
  );
  return {
    section,
    asked,
    setSection,
    // Um objeto novo a cada pedido: o painel já aberto em outra página vai para a das máquinas.
    manage: () => {
      setAsked({ page: 'machines' });
      setSection('settings');
    },
  };
}

/**
 * O seletor de pastas do app, enquanto há um pedido de pasta em aberto: numa janela ao lado das do
 * palco, com largura própria (as outras encolhem para ela caber), dizendo de qual máquina são as
 * pastas (a em foco).
 */
function Picker({
  picking,
  machines,
}: {
  readonly picking: Picking;
  readonly machines: Fleet;
}): ReactElement | null {
  if (picking.request === undefined) return null;
  const here = machines.list.find((machine) => machine.id === machines.focused)?.name ?? '';
  return (
    <Layout variant="beside">
      <PickerComponent
        machine={here}
        onCancel={picking.cancel}
        onChoose={picking.choose}
        title={picking.request.title}
      />
    </Layout>
  );
}

/**
 * O trabalho numa máquina: a barra de título (com a faixa de contextos ao lado da marca) e a barra
 * de atividades direto no fundo da janela, e a seção escolhida em quadros flutuantes que ocupam o
 * resto (a barra lateral, que pode ser recolhida, e as janelas): a de trabalho (os chats, os agentes
 * e as salas, juntos) ou as Configurações. Cada aba da faixa é um contexto (a pasta pessoal ou um
 * projeto aberto), com a sua mesa de janelas: a barra lateral mostra só os chats dele; a barra de
 * atividades, as janelas dele; e nada de outro contexto abre na mesa dele. Enquanto o servidor não
 * diz a aparência, a seção fica no esboço. Com um pedido de pasta em aberto (a máquina é remota), o
 * seletor de pastas do app abre numa janela ao lado.
 */
function Frame({
  machines,
  appearance,
  collapsed,
  onToggle,
  picking,
  arrived,
  fitting,
}: WorkProps & ArrivalProps & FittingProps & { readonly picking: Picking }): ReactElement {
  const { section, asked, setSection, manage } = useSection(machines.entry?.kind === 'manage');
  const { place, desk, strip } = useWorkplace(machines, manage);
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
  const chats = useChatsSlot(desk, connect);
  return (
    <>
      <TitleBarComponent contexts={strip} />
      <Layout variant="workspace">
        <ActivityBarComponent
          automating={showing('automations')}
          browsing={showing('browser')}
          onAutomate={() => reveal('automations')}
          onBrowse={() => reveal('browser')}
          collapsed={collapsed}
          onSelect={select}
          onToggle={onToggle}
          section={section}
          tools={tools}
        />
        <Layout variant="stage">
          {!appearance.settled && <BootComponent collapsed={collapsed} />}
          {appearance.settled && section === 'agents' && (
            <AgentsPanel
              arrived={arrived}
              chats={chats}
              collapsed={collapsed}
              desk={desk}
              onConnect={connect}
              place={place}
            />
          )}
          {appearance.settled && section === 'settings' && (
            <SettingsPanel
              appearance={appearance}
              collapsed={collapsed}
              machines={machines}
              open={asked}
            />
          )}
          <Picker machines={machines} picking={picking} />
        </Layout>
      </Layout>
      <StatusBarComponent
        fitting={fitting}
        machines={machines}
        running={
          <RunningComponent
            chats={chats}
            group={place.group}
            onOpen={(context) => {
              work();
              desk.tiles.open(context);
            }}
          />
        }
      />
    </>
  );
}

/**
 * A parte de trabalho do app, a de uma máquina só: a casca a monta com `key` na máquina em foco, e
 * tudo aqui dentro (o contexto escolhido, os chats, as mesas de janelas, os recursos lidos) nasce de
 * novo quando o foco troca, sem nada da máquina de antes. Enquanto o que é dela chega, cada área fica
 * na mesma caixa: a faixa com as abas que já mostrava, a barra lateral com o esboço, e os quadros da
 * mesa dela sem a entrada (`arrived`). Com uma máquina remota, a pasta de um projeto é pedida no
 * seletor do próprio app (o diálogo do sistema só enxerga este aparelho): quem pede lá embaixo o acha
 * pelo `Provider`, e a janela dele abre ao lado.
 */
function Work(props: WorkProps & ArrivalProps & FittingProps): ReactElement {
  const picking = usePicking();
  const { Provider } = usePicker();
  const remote = (props.machines.focused ?? LOCAL_MACHINE) !== LOCAL_MACHINE;
  return (
    <Provider value={remote ? picking.ask : undefined}>
      <Frame {...props} picking={picking} />
    </Provider>
  );
}

/**
 * A moldura sem o trabalho de nenhuma máquina: a barra de título (com a faixa dada), o lugar da barra
 * de atividades, o que vai no palco e, na barra de status, só os quadros das máquinas (a fila de
 * comandos e o plano das contas são da máquina em foco, que não está sendo lida). Enquanto o trabalho
 * está chegando (`arriving`: o foco trocando), o lugar da fila e o do plano ficam com um esboço, sem
 * texto.
 */
function Bare({
  machines,
  fitting,
  strip,
  arriving = false,
  children,
}: FittingProps & {
  readonly machines: Fleet;
  readonly strip: ReactNode;
  readonly arriving?: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <>
      <TitleBarComponent contexts={strip} />
      <Layout variant="workspace">
        {/* O lugar da barra de atividades: o que vai no palco fica onde a seção vai estar. */}
        <Bar orientation="vertical">{null}</Bar>
        <Layout variant="stage">{children}</Layout>
      </Layout>
      <Bar orientation="status">
        <Spacer />
        {arriving && <Sketch />}
        <MachinesComponent fitting={fitting} machines={machines} />
        {arriving && <Sketch />}
      </Bar>
    </>
  );
}

/**
 * Uma remota que não se usa agora: sem conexão, ou presa pela sincronização da versão do servidor
 * de lá. A local sempre se usa.
 */
function unusable(machine: Machine): boolean {
  if (machine.local) return false;
  return machine.state !== 'connected' || SYNC_BLOCKING.has(machine.sync?.state ?? 'current');
}

/**
 * A última máquina para onde o foco foi numa troca (`arriving`): a árvore dela, quando monta, sabe que
 * chegou de uma troca.
 */
function useArrival(arriving: string | undefined): string | undefined {
  const [arrival, setArrival] = useState(arriving);
  if (arriving !== undefined && arriving !== arrival) setArrival(arriving);
  return arrival;
}

/**
 * O que o app mostra dentro da casca. Enquanto o foco troca, a moldura com a faixa (o grupo de
 * destino destacado, com a aba pedida) e o esboço da seção, nas mesmas caixas do trabalho: a troca só
 * muda o que há dentro das áreas. Com a máquina em foco sem conexão (ou bloqueada pela sincronização da
 * versão do servidor de lá), a moldura com a faixa (as abas das outras máquinas levam a elas) e, no lugar das janelas, o aviso com as saídas: nada dela é lido,
 * e ninguém fica vendo a árvore carregar e falhar. Senão, o trabalho na máquina em foco, com `key`
 * nela. As listagens das máquinas (as abas de cada grupo da faixa) ficam lidas aqui, na casca, que
 * não remonta: a faixa da moldura e a do trabalho, que nascem de novo na troca, já as acham. O mesmo
 * com o encolhimento dos quadros das máquinas na barra de status: a barra que nasce de novo na troca
 * já nasce no passo de antes, sem mostrar os nomes que não cabem.
 */
function Stage({ machines, appearance, collapsed, onToggle }: WorkProps): ReactElement {
  const { focused } = machines;
  const arrival = useArrival(machines.arriving);
  const fitting = useFit(machines.list);
  useElsewhere(machines.several ? machines.list.map((machine) => machine.id) : []);
  const signs = signsOf(useMarks(), focused ?? LOCAL_MACHINE);
  const manage = (): void => machines.focus(LOCAL_MACHINE, { kind: 'manage' });
  const strip = <ContextsComponent {...signs} machines={machines} onManage={manage} />;
  if (focused === undefined)
    return (
      <Bare arriving fitting={fitting} machines={machines} strip={strip}>
        <BootComponent collapsed={collapsed} />
      </Bare>
    );
  const machine = machines.list.find((one) => one.id === focused);
  if (machine !== undefined && unusable(machine))
    return (
      <Bare fitting={fitting} machines={machines} strip={strip}>
        <DownComponent
          machine={machine}
          onChanged={machines.reload}
          onHome={() => machines.focus(LOCAL_MACHINE)}
          onManage={manage}
        />
      </Bare>
    );
  return (
    <Work
      appearance={appearance}
      arrived={arrival === focused}
      collapsed={collapsed}
      fitting={fitting}
      key={focused}
      machines={machines}
      onToggle={onToggle}
    />
  );
}

/**
 * O app: a casca e, dentro dela, o trabalho na máquina em foco. A casca é o que é deste aparelho: a
 * aparência (com o fundo atrás de tudo, que o vidro das janelas deixa ver), a barra lateral recolhida
 * ou não, e as máquinas (a local e as remotas) com a em foco. O trabalho (`Work`: a barra de
 * título com a faixa de contextos, a barra de atividades, a seção escolhida e a barra de status) é de
 * uma máquina só, e monta com `key` nela: ao trocar de máquina, tudo desmonta e nasce de novo, para o
 * que é de uma nunca aparecer na outra. Entre uma e outra (o processo principal ainda trocando o
 * foco), e enquanto a máquina em foco está sem conexão, fica só a moldura (`Stage`). A troca não mexe
 * no layout: a faixa, a barra lateral, a área das janelas e as barras ficam nas mesmas caixas antes,
 * durante e depois dela, com um esboço onde o que é da outra máquina ainda não chegou.
 */
export function AppView(): ReactElement {
  const [collapsed, setCollapsed] = useState(false);
  const appearance = usePreferences();
  const machines = useFleet();
  return (
    <Layout variant="window">
      <Stage
        appearance={appearance}
        collapsed={collapsed}
        machines={machines}
        onToggle={() => setCollapsed(!collapsed)}
      />
      {appearance.backdrop === 'ascii' && <AsciiArt />}
      {appearance.wallpaper !== undefined && <Wallpaper source={appearance.wallpaper} />}
    </Layout>
  );
}
