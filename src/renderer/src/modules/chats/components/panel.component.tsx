import { useState, type ReactElement, type ReactNode } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Ring } from '../../../design-system/primitives/ring.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type {
  Chat,
  ChatContext,
  ChatEvent,
  Pending,
} from '../../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import type { Opening, useLibrary } from '../hooks/use-library.hook';
import { useChoices, type Choices } from '../hooks/use-choices.hook';
import { useSession, type Session } from '../hooks/use-session.hook';
import { useConversation, type Conversation, type Message } from '../hooks/use-conversation.hook';
import type { Activity } from '../hooks/use-activity.hook';
import { usePresence } from '../hooks/use-presence.hook';
import { useThread, type Thread } from '../hooks/use-thread.hook';
import { useHelpers } from '../hooks/use-helpers.hook';
import { useStatus } from '../hooks/use-status.hook';
import { useImages } from '../hooks/use-images.hook';
import { useViewer } from '../hooks/use-viewer.hook';
import { useTask, type Task } from '../hooks/use-task.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AskComponent } from './ask.component';
import { ComposerComponent } from './composer.component';
import { ConversationComponent } from './conversation.component';
import { FaceComponent } from './face.component';
import { SetupComponent } from './setup.component';
import { WorkspaceComponent } from './workspace.component';
import { StarterComponent } from './starter.component';
import { ThreadComponent, type ThreadPart } from './thread.component';
import { ViewerComponent } from './viewer.component';
import { WelcomeComponent } from './welcome.component';
import type { ChatTile, Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useRuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { useDraft, type DraftEditor } from '../../agents/hooks/use-draft.hook';
import { useText } from '../../language/hooks/use-text.hook';
import type { AgentContext } from '../../projects/components/context.component';
import { ContextDockComponent } from '../../projects/components/context-dock.component';
import { DockComponent } from '../../projects/components/dock.component';

type Usage = Extract<ChatEvent, { type: 'usage' }>;
type Library = ReturnType<typeof useLibrary>;

/** Sem saber o que os chats fazem: nenhum trabalhando, esperando ou não lido. */
const QUIET: Activity = { working: [], asking: [], approving: [], unread: [] };

/** Os botões de maximizar e fechar a janela, no canto do cabeçalho (como nas outras janelas). */
function Frame({ tile }: { readonly tile: ChatTile }): ReactElement {
  const text = useText();
  return (
    <>
      <IconButton
        icon={tile.maximized ? 'shrink' : 'enlarge'}
        label={tile.maximized ? text.restore : text.maximize}
        onPress={tile.toggleMaximize}
        shape="tiny"
      />
      <IconButton icon="close" label={text.close} onPress={tile.close} shape="tiny" />
    </>
  );
}

/**
 * O cabeçalho da janela: o chat aberto (a marca do provedor ou a da sala, o título, o modelo e
 * apagar) ou o chat novo, e os botões da janela.
 */
function Heading({
  chat,
  thread,
  crew,
  tile,
  task,
}: {
  readonly chat: Chat | undefined;
  readonly thread: Thread;
  readonly crew: Crew;
  readonly tile: ChatTile;
  /** Concluir, abandonar, arquivar e apagar a tarefa do chat aberto (nenhum: um chat novo). */
  readonly task: Task | undefined;
}): ReactElement {
  const wording = useWording();
  if (!chat)
    return (
      <>
        <Text inline>{wording.newChat}</Text>
        <Spacer />
        <Frame tile={tile} />
      </>
    );
  return (
    <>
      <FaceComponent chat={chat} crew={crew} members={thread.members} size="small" />
      <Text inline>{chat.title.trim() || wording.untitled}</Text>
      <Text inline size="small" tone="faint">
        {chat.runtime.model}
      </Text>
      <Spacer />
      {task && <TaskActions task={task} />}
      <IconButton
        disabled={thread.busy}
        icon="remove"
        label={wording.removeChat}
        onPress={() => task?.onRemove()}
        shape="tiny"
        tone="danger"
      />
      <Frame tile={tile} />
    </>
  );
}

/**
 * Concluir (ou reabrir) a tarefa de iteração, abandonar (ou retomar) e arquivar (ou desarquivar) a
 * tarefa, no cabeçalho da janela.
 */
function TaskActions({ task }: { readonly task: Task }): ReactElement {
  const wording = useWording();
  const archiving = !task.archived;
  const { onConclude } = task;
  return (
    <>
      {onConclude && (
        <IconButton
          disabled={task.busy}
          icon={task.concluded ? 'resume' : 'conclude'}
          label={task.concluded ? wording.reopenChat : wording.concludeChat}
          onPress={() => onConclude(!task.concluded)}
          shape="tiny"
        />
      )}
      <IconButton
        icon={task.abandoned ? 'resume' : 'abandon'}
        label={task.abandoned ? wording.resumeChat : wording.abandonChat}
        onPress={() => task.onAbandon(!task.abandoned)}
        shape="tiny"
      />
      <IconButton
        disabled={archiving && task.blocked !== undefined}
        icon={archiving ? 'archive' : 'unarchive'}
        label={archiving ? (task.blocked ?? wording.archiveChat) : wording.unarchiveChat}
        onPress={() => task.onArchive(archiving)}
        shape="tiny"
      />
    </>
  );
}

type History = Extract<Conversation['state'], { status: 'ready' }>['history'];

/** Uma conversa como entra na tela junto das outras. */
function partOf(history: History, running = history.running): ThreadPart {
  const { chat, events, pending, partial } = history;
  return { chat, events, partial, running, asking: pending !== null };
}

/** Se o chat é de uma sala: um agente que recebeu uma tarefa ou que tem outros trabalhando para ele. */
function isRoom(chat: Chat, thread: Thread): boolean {
  return chat.parent !== undefined || thread.members.length > 0;
}

/** Na sala, o convite da caixa diz para quem a mensagem vai: quem a conduz. */
function useInvitation(chat: Chat | undefined, thread: Thread, crew: Crew): string | undefined {
  const wording = useWording();
  if (!chat?.subject || !isRoom(chat, thread)) return undefined;
  const { slug } = chat.subject;
  return wording.messageTo(crew.agents.find((agent) => agent.slug === slug)?.name ?? slug);
}

/** Se o chat está respondendo ou esperando a pessoa, mesmo sem ter sido mandado daqui. */
function isBusy(activity: Activity, chat: string | undefined): boolean {
  return [...activity.working, ...activity.asking].includes(chat ?? '');
}

/** O que o chat aberto mostra: só a conversa dele ou, numa sala, as conversas de todos juntas. */
function Talk({
  history,
  running,
  thread,
  crew,
}: {
  readonly history: History;
  readonly running: boolean;
  readonly thread: Thread;
  readonly crew: Crew;
}): ReactElement {
  const { chat, events, partial } = history;
  if (!isRoom(chat, thread))
    return (
      <ConversationComponent arriving={partial} chat={chat.id} events={events} running={running} />
    );
  return (
    <ThreadComponent
      caller={thread.caller && partOf(thread.caller)}
      crew={crew}
      onStop={(id) => void thread.stop(id)}
      parts={[partOf(history, running), ...thread.histories.map((one) => partOf(one))]}
    />
  );
}

/** As imagens da conversa (e da sala) abrem no visualizador, todas juntas, por cima da janela. */
function Viewable({
  conversation,
  thread,
  children,
}: {
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly children: ReactNode;
}): ReactElement {
  const { state } = conversation;
  const own = state.status === 'ready' ? [state.history] : [];
  const images = useImages([...own, ...thread.histories]);
  const [start, setStart] = useState<number>();
  const { Provider } = useViewer();
  const open = (chat: string, path: string): void => {
    const found = images.findIndex((image) => image.chat === chat && image.path === path);
    setStart(Math.max(0, found));
  };
  return (
    <Provider value={open}>
      {children}
      {start !== undefined && (
        <ViewerComponent images={images} onClose={() => setStart(undefined)} start={start} />
      )}
    </Provider>
  );
}

/** O conteúdo do chat aberto: o histórico (ou como ele está chegando) e o aviso de conta faltando. */
function Opened({
  conversation,
  thread,
  crew,
}: {
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly crew: Crew;
}): ReactElement {
  const wording = useWording();
  const { state, running } = conversation;
  if (state.status === 'failed') return <Text tone="danger">{wording.chatFailed}</Text>;
  if (state.status !== 'ready')
    return (
      <Text size="small" tone="faint">
        {wording.loading}
      </Text>
    );
  return (
    <>
      <Talk crew={crew} history={state.history} running={running} thread={thread} />
      {state.history.connection === null && (
        <Text size="small" tone="danger">
          {wording.unlinked}
        </Text>
      )}
    </>
  );
}

/** A janela de contexto do chat aberto, num anel dentro da caixa (nada antes do primeiro turno). */
function Context({ usage }: { readonly usage: Usage | undefined }): ReactElement | null {
  const wording = useWording();
  if (!usage) return null;
  const value = usage.limit === undefined ? undefined : usage.used / usage.limit;
  return <Ring label={wording.context(usage.used, usage.limit)} value={value} />;
}

/** O chat aberto: o do histórico (que já traz o título novo enquanto o turno roda) ou o da lista. */
function openedChat(
  opened: string | undefined,
  conversation: Conversation,
  list: readonly Chat[],
): Chat | undefined {
  if (opened === undefined) return undefined;
  const { state } = conversation;
  if (state.status === 'ready' && state.history.chat.id === opened) return state.history.chat;
  return list.find((chat) => chat.id === opened);
}

/** As contas desta máquina, quando chegaram (sem conseguir lê-las, nenhuma). */
function accountsOf(
  state: ReturnType<typeof useConnections>['state'],
): readonly Connection[] | undefined {
  if (state.status === 'loading') return undefined;
  return state.status === 'ready' ? state.connections : [];
}

/** O que a janela mostra sem chat aberto: nada enquanto as contas chegam, as boas-vindas sem nenhuma, ou o começo de um chat. */
function blank(accounts: readonly Connection[] | undefined): 'loading' | 'welcome' | 'starter' {
  if (accounts === undefined) return 'loading';
  return accounts.length === 0 ? 'welcome' : 'starter';
}

type Shown = ReturnType<typeof blank> | 'opened';

/** Se a janela tem a caixa de mensagem: num chat aberto ou começando um. */
function boxed(shown: Shown): boolean {
  return shown === 'opened' || shown === 'starter';
}

/** O que a janela mostra: as boas-vindas, o começo de um chat ou o chat aberto (nada enquanto as contas chegam). */
function Body({
  shown,
  conversation,
  thread,
  crew,
  onConnect,
}: {
  readonly shown: Shown;
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly crew: Crew;
  readonly onConnect: () => void;
}): ReactElement | undefined {
  if (shown === 'welcome') return <WelcomeComponent onConnect={onConnect} />;
  if (shown === 'starter') return <StarterComponent />;
  if (shown !== 'opened') return undefined;
  return (
    <Viewable conversation={conversation} thread={thread}>
      <Opened conversation={conversation} crew={crew} thread={thread} />
    </Viewable>
  );
}

/** Os seletores de um chat novo: o rascunho e a conta. */
interface Setup {
  readonly editor: DraftEditor;
  readonly choices: Choices;
}

/**
 * Os seletores dentro da caixa: os do chat novo (lembrados) ou, num chat aberto, os dele e a janela
 * de contexto.
 */
function Controls({
  shown,
  fresh,
  live,
  workspace,
}: {
  readonly shown: Shown;
  readonly fresh: Setup;
  readonly live: Session | undefined;
  /** Onde o chat trabalha, num projeto. */
  readonly workspace: ReactNode;
}): ReactElement | null {
  if (shown === 'starter')
    return (
      <>
        <SetupComponent choices={fresh.choices} editor={fresh.editor} />
        {workspace}
      </>
    );
  if (!live) return null;
  return (
    <>
      <SetupComponent choices={live.choices} editor={live.editor} />
      {workspace}
      <Context usage={live.usage} />
    </>
  );
}

/** Onde o chat trabalha: a escolha do novo ou o lugar do aberto (fora de um projeto, nada). */
function Where({
  tile,
  current,
  selected,
  onChoose,
}: {
  readonly tile: ChatTile;
  readonly current: Chat | undefined;
  readonly selected: string;
  readonly onChoose: (choice: string) => void;
}): ReactElement | null {
  const fresh = tile.chat === undefined;
  const project = fresh ? tile.project : current?.project;
  if (project === undefined) return null;
  return (
    <WorkspaceComponent
      chat={fresh ? undefined : current}
      onChoose={onChoose}
      project={project}
      selected={selected}
    />
  );
}

/** O pedido de um agente (ou subagente) que trabalha para o chat aberto, dizendo de quem é. */
function MemberAsk({
  thread,
  asking,
  crew,
}: {
  readonly thread: Thread;
  readonly asking: NonNullable<Thread['asking']>;
  readonly crew: Crew;
}): ReactElement {
  const wording = useWording();
  const { chat, pending } = asking;
  const agent = crew.agents.find((candidate) => candidate.slug === chat.subject?.slug);
  return (
    <>
      <Text size="small" tone="muted">
        {wording.askedBy(chat.subagent?.label ?? agent?.name ?? chat.title)}
      </Text>
      <AskComponent
        onAnswer={(answer) => void thread.answer(chat.id, pending.id, answer)}
        pending={pending}
      />
    </>
  );
}

/**
 * Embaixo da janela: o pedido que espera a pessoa (do chat aberto ou, depois, de um agente que
 * trabalha para ele), ou a caixa de mensagem.
 */
function footerOf({
  conversation,
  thread,
  crew,
  composer,
}: {
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly crew: Crew;
  readonly composer: ReactElement | undefined;
}): ReactElement | undefined {
  const pending = pendingOf(conversation);
  if (pending)
    return (
      <AskComponent
        onAnswer={(answer) => void conversation.answer(pending.id, answer)}
        pending={pending}
      />
    );
  if (!thread.asking) return composer;
  return <MemberAsk asking={thread.asking} crew={crew} thread={thread} />;
}

/** Como o chat novo nasce: o modelo e a conta escolhidos (nada, sem conta). */
function openingOf(account: string | undefined, runtime: Runtime | undefined): Opening | undefined {
  if (account === undefined || runtime === undefined) return undefined;
  return { connection: account, runtime };
}

/** O pedido que o turno do chat aberto espera a pessoa responder (nenhum). */
function pendingOf(conversation: Conversation): Pending | null {
  const { state } = conversation;
  return state.status === 'ready' ? state.history.pending : null;
}

/** O chat e todos os que nasceram dele, em qualquer nível. */
function lineageOf(chat: Chat, list: readonly Chat[]): Chat[] {
  const all = [chat];
  const seen = new Set([chat.id]);
  for (const one of all) {
    for (const child of list) {
      const born = child.parent === one.id || child.subagent?.caller === one.id;
      if (!born || seen.has(child.id)) continue;
      seen.add(child.id);
      all.push(child);
    }
  }
  return all;
}

/**
 * Como chamar com quem um chat conversa: o agente ou a sala, pelo nome; num chat livre, o harness.
 */
function nameOf(
  chat: Chat | undefined,
  crew: Crew,
  harnessName: (provider: string) => string,
): string | undefined {
  if (!chat) return undefined;
  const { subject } = chat;
  const known = subject?.kind === 'room' ? crew.rooms : crew.agents;
  const named = known.find((one) => one.slug === subject?.slug)?.name ?? subject?.slug;
  return named ?? harnessName(chat.runtime.provider);
}

/**
 * De quem é o que a seção lateral mostra. Um chat de agente ou de sala conduz a tarefa, então soma os
 * que nasceram dele. Um chat comum conta só o dele: o que os agentes que ele chamou rodaram fica nos
 * chats deles.
 */
function benchedWith(chat: Chat, list: readonly Chat[]): Chat[] {
  return chat.subject ? lineageOf(chat, list) : [chat];
}

/**
 * A janela do chat aberto: a do `chat.md` ou, se o histórico já tem uma mais nova (a lista é relida
 * de tempos em tempos), a do histórico, com o tamanho da janela que o `chat.md` sabe.
 */
function latest(saved: ChatContext | undefined, usage: Usage | undefined): ChatContext | undefined {
  if (!usage || (saved && saved.at >= usage.at)) return saved;
  const { type: _type, ...context } = usage;
  const limit = context.limit ?? saved?.limit;
  return limit === undefined ? context : { ...context, limit };
}

/**
 * As janelas de contexto que a seção lateral mostra, como o `chat.md` de cada chat a guarda (o chat
 * aberto, de antes de ela ir para o `chat.md`, pelo último uso do histórico). Um chat de agente ou de
 * sala conduz a tarefa: mostra a dele e a de cada agente que nasceu dele, na ordem em que nasceram,
 * mesmo os que ainda não terminaram o primeiro turno (sem leitura). Um chat comum mostra só a dele:
 * os agentes que ele chamou mostram as suas nos chats deles.
 */
function contextsOf(
  chat: Chat,
  list: readonly Chat[],
  events: readonly ChatEvent[],
): AgentContext[] {
  const usage = events.findLast((event): event is Usage => event.type === 'usage');
  const own = latest((list.find((other) => other.id === chat.id) ?? chat).context, usage);
  if (!chat.subject) return own ? [{ chat: chat.id, context: own }] : [];
  return lineageOf(chat, list).map((one) => ({
    chat: one.id,
    context: one.id === chat.id ? own : one.context,
  }));
}

/**
 * A seção lateral do chat aberto: a janela de contexto de cada agente da conversa e, num projeto, os
 * sandboxes e os testes de onde ele trabalha (a cópia da tarefa, ou o projeto) e, num chat de agente
 * ou de sala, os dos agentes que ele chamou.
 */
function Bench({
  conversation,
  crew,
  list,
  tile,
  pulls,
}: {
  readonly conversation: Conversation;
  readonly crew: Crew;
  readonly list: readonly Chat[];
  readonly tile: ChatTile;
  readonly pulls: ReadonlyMap<string, readonly PullView[]> | undefined;
}): ReactElement | null {
  const { state } = conversation;
  const { nameOf: harnessName } = useRuntimeLabel();
  if (state.status !== 'ready') return null;
  const { chat } = state.history;
  const { project } = chat;
  const people = {
    contexts: contextsOf(chat, list, state.history.events),
    nameOf: (id: string) =>
      nameOf(
        list.find((one) => one.id === id),
        crew,
        harnessName,
      ),
    renderFace: (id: string) => {
      const asker = list.find((one) => one.id === id);
      return asker && <FaceComponent chat={asker} crew={crew} size="small" />;
    },
  };
  if (project === undefined)
    return <ContextDockComponent chat={chat.id} key={chat.id} {...people} />;
  const chats = benchedWith(chat, list);
  return (
    <DockComponent
      {...people}
      branches={chats.flatMap((one) => (one.worktree ? [one.worktree.branch] : []))}
      chat={chat.id}
      chats={chats.map((one) => one.id)}
      folders={chats.map((one) => one.worktree?.path ?? one.project ?? project)}
      key={chat.id}
      onBrowse={tile.browse}
      project={project}
      pulls={chats.flatMap((one) => pulls?.get(one.id) ?? [])}
      since={chats.map((one) => one.createdAt).toSorted()[0]}
    />
  );
}

/** O chat novo no lugar escolhido: fora de um projeto, na pasta dele ou numa worktree. */
function placed(
  opening: Opening,
  project: string | undefined,
  chosen: string,
  message: string,
): Opening {
  if (project === undefined) return opening;
  if (chosen === '' || 'subject' in opening) return { ...opening, project };
  const worktree =
    chosen === '+new'
      ? ({ kind: 'new', name: message } as const)
      : ({ kind: 'existing', id: chosen } as const);
  return { ...opening, project, worktree };
}

/**
 * A caixa de mensagem do chat: manda ao aberto ou cria o novo com a primeira mensagem, no lugar
 * escolhido nela (num projeto, a pasta dele ou uma worktree).
 */
function MessageBox({
  tile,
  shown,
  fresh,
  live,
  change,
  conversation,
  library,
  current,
  invitation,
}: {
  readonly tile: ChatTile;
  readonly shown: Shown;
  readonly fresh: Setup;
  readonly live: Session | undefined;
  readonly change: ReturnType<typeof useSession>['change'];
  readonly conversation: Conversation;
  readonly library: Library;
  readonly current: Chat | undefined;
  readonly invitation: string | undefined;
}): ReactElement {
  const wording = useWording();
  const [place, setPlace] = useState('');
  const { chat: opened, project } = tile;
  const { account } = fresh.choices;
  const send = async (message: Message): Promise<AppError | undefined> => {
    if (opened !== undefined)
      return conversation.send(message, opened, change).finally(library.reload);
    const opening = openingOf(account, fresh.editor.runtime);
    if (!opening) return { code: 'no-account', message: wording.noAccounts };
    const created = await library.create(placed(opening, project, place, message.text));
    if (!created.ok) return created.error;
    tile.opened(created.value.id);
    return conversation.send(message, created.value.id).finally(library.reload);
  };
  const workspace = <Where current={current} onChoose={setPlace} selected={place} tile={tile} />;
  return (
    <ComposerComponent
      controls={<Controls fresh={fresh} live={live} shown={shown} workspace={workspace} />}
      disabled={opened === undefined ? account === undefined : change === undefined}
      onSend={send}
      onStop={() => void conversation.stop()}
      placeholder={invitation}
      running={conversation.running}
    />
  );
}

/**
 * A janela de um chat, entre as janelas da seção: o chat aberto, com a caixa de mensagem presa
 * embaixo. Sem nenhum provedor conectado, ela só dá as boas-vindas e leva às conexões, sem caixa.
 * Sem chat, ela começa um novo: o modelo, o esforço, as aprovações e a conta se escolhem dentro da
 * caixa (lembrados para o próximo), e a primeira mensagem cria o chat e a janela passa a mostrá-lo.
 * Os agentes e as salas não se escolhem aqui: o próprio chat os chama quando a tarefa pede. Cada
 * chamada abre uma conversa com eles, que aparece aqui mesmo, junto, como uma conversa entre vários.
 * Os subagentes não entram nela: aparecem como processos, e cada um abre o próprio chat ao lado.
 * Quando o turno pede algo à pessoa (uma permissão, perguntas), o pedido toma o lugar da caixa. Num
 * projeto, quando um sandbox sobe ou um teste é pedido, uma seção presa à direita os mostra.
 */
export function PanelComponent({
  tile,
  crew,
  library,
  activity = QUIET,
  onConnect,
  pulls,
}: {
  /**
   * A janela: o chat que ela mostra (nenhum, o começo de um novo), o projeto em que um novo trabalha
   * e como ela fecha e cresce.
   */
  readonly tile: ChatTile;
  /** Os agentes e as salas: os rostos dos chats com eles. */
  readonly crew: Crew;
  /** Os chats: criar, apagar e reler a lista (a barra lateral mostra a mesma). */
  readonly library: Library;
  /** O que os chats estão fazendo: quando muda, as conversas dos agentes são relidas. */
  readonly activity?: Activity;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
  readonly pulls?: ReadonlyMap<string, readonly PullView[]> | undefined;
}): ReactElement {
  const wording = useWording();
  const accounts = accountsOf(useConnections().state);
  const { chat: opened } = tile;
  const editor = useDraft(
    [],
    undefined,
    (accounts ?? []).map((connection) => connection.provider),
  );
  // Um chat novo à mostra relê as últimas escolhas: a troca feita em outra janela já vem nele.
  const choices = useChoices(editor, accounts, opened === undefined && tile.shown);
  // Quem pediu a tarefa pode mandar mais trabalho ao chat aberto: aí ele é relido.
  // Só conta como lido o chat que a pessoa vê: a aba dele à mostra, com o app em primeiro plano.
  const watching = usePresence() && tile.shown;
  const conversation = useConversation(opened, undefined, isBusy(activity, opened), watching);
  const { session, change } = useSession(opened, conversation, accounts);
  const list = library.state.status === 'ready' ? library.state.chats : [];
  const thread = useThread(opened, list, activity, { watching });
  const shown: Shown = opened === undefined ? blank(accounts) : 'opened';
  const current = openedChat(opened, conversation, list);
  const invitation = useInvitation(current, thread, crew);
  const listed = list.find((one) => one.id === opened);
  const taskOf = useTask({ activity, pulls, library, closeChats: tile.closeChats });
  const task = listed && taskOf(listed, [...thread.members, ...thread.helpers]);
  const statusOf = useStatus(activity, list);
  const { Provider: Helping } = useHelpers();
  const composer = boxed(shown) ? (
    <MessageBox
      change={change}
      conversation={conversation}
      current={current}
      fresh={{ editor, choices }}
      invitation={invitation}
      library={library}
      live={session}
      shown={shown}
      tile={tile}
    />
  ) : undefined;
  return (
    <Window
      aside={
        <Bench conversation={conversation} crew={crew} list={list} pulls={pulls} tile={tile} />
      }
      centered={shown !== 'opened'}
      follow={shown === 'opened'}
      footer={footerOf({ conversation, thread, crew, composer })}
      header={<Heading chat={current} crew={crew} task={task} thread={thread} tile={tile} />}
      moves={tile.moves}
    >
      {library.state.status === 'failed' && <Text tone="danger">{wording.chatsFailed}</Text>}
      <Helping value={{ chats: list, statusOf, open: (id) => tile.openBeside?.(id) }}>
        <Body
          conversation={conversation}
          crew={crew}
          onConnect={onConnect}
          shown={shown}
          thread={thread}
        />
      </Helping>
    </Window>
  );
}
