import { useState, type ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Ring } from '../../../design-system/primitives/ring.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Chat, ChatEvent, Pending, Subject } from '../../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import type { Opening, useLibrary } from '../hooks/use-library.hook';
import { useChoices, type Choices } from '../hooks/use-choices.hook';
import { useSession, type Session } from '../hooks/use-session.hook';
import { useConversation, type Conversation, type Message } from '../hooks/use-conversation.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AskComponent } from './ask.component';
import { ComposerComponent } from './composer.component';
import { ConversationComponent } from './conversation.component';
import { FaceComponent } from './face.component';
import { SetupComponent } from './setup.component';
import { StarterComponent } from './starter.component';
import { SubjectComponent } from './subject.component';
import { WelcomeComponent } from './welcome.component';
import type { ChatTile, Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useDraft, type DraftEditor } from '../../agents/hooks/use-draft.hook';
import { useText } from '../../language/hooks/use-text.hook';

type Usage = Extract<ChatEvent, { type: 'usage' }>;
type Library = ReturnType<typeof useLibrary>;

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
 * O cabeçalho da janela: o chat aberto (a marca do provedor, o título, o modelo e apagar) ou o chat
 * novo, e os botões da janela.
 */
function Heading({
  chat,
  crew,
  tile,
  onRemove,
}: {
  readonly chat: Chat | undefined;
  readonly crew: Crew;
  readonly tile: ChatTile;
  readonly onRemove: (id: string) => void;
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
      <FaceComponent chat={chat} crew={crew} size="small" />
      <Text inline>{chat.title.trim() || wording.untitled}</Text>
      <Text inline size="small" tone="faint">
        {chat.runtime.model}
      </Text>
      <Spacer />
      <IconButton
        icon="remove"
        label={wording.removeChat}
        onPress={() => onRemove(chat.id)}
        shape="tiny"
        tone="danger"
      />
      <Frame tile={tile} />
    </>
  );
}

/** O conteúdo do chat aberto: o histórico (ou como ele está chegando) e o aviso de conta faltando. */
function Opened({ conversation }: { readonly conversation: Conversation }): ReactElement {
  const wording = useWording();
  const { state, running } = conversation;
  if (state.status === 'failed') return <Text tone="danger">{wording.chatFailed}</Text>;
  if (state.status !== 'ready')
    return (
      <Text size="small" tone="faint">
        {wording.loading}
      </Text>
    );
  const { chat, events, connection, partial } = state.history;
  return (
    <>
      <ConversationComponent arriving={partial} chat={chat.id} events={events} running={running} />
      {connection === null && (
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
  onConnect,
}: {
  readonly shown: Shown;
  readonly conversation: Conversation;
  readonly onConnect: () => void;
}): ReactElement | undefined {
  if (shown === 'welcome') return <WelcomeComponent onConnect={onConnect} />;
  if (shown === 'starter') return <StarterComponent />;
  return shown === 'opened' ? <Opened conversation={conversation} /> : undefined;
}

/** Os seletores de um chat novo: com quem ele conversa, o rascunho e a conta. */
interface Setup {
  readonly editor: DraftEditor;
  readonly choices: Choices;
  readonly crew: Crew;
  readonly subject: Subject | undefined;
  readonly onSubject: (subject?: Subject) => void;
}

/**
 * Os seletores dentro da caixa: os do chat novo (lembrados) ou, num chat aberto, os dele e a janela
 * de contexto.
 */
function Controls({
  shown,
  fresh,
  live,
}: {
  readonly shown: Shown;
  readonly fresh: Setup;
  readonly live: Session | undefined;
}): ReactElement | null {
  if (shown === 'starter')
    return (
      <>
        {(fresh.crew.agents.length > 0 || fresh.crew.rooms.length > 0) && (
          <SubjectComponent crew={fresh.crew} onChoose={fresh.onSubject} subject={fresh.subject} />
        )}
        {fresh.subject === undefined && (
          <SetupComponent choices={fresh.choices} editor={fresh.editor} />
        )}
      </>
    );
  if (!live) return null;
  return (
    <>
      <SetupComponent choices={live.choices} editor={live.editor} />
      <Context usage={live.usage} />
    </>
  );
}

/** Embaixo da janela: o pedido que o turno espera a pessoa responder, ou a caixa de mensagem. */
function footerOf(
  pending: Pending | null,
  conversation: Conversation,
  composer: ReactElement | undefined,
): ReactElement | undefined {
  if (!pending) return composer;
  return (
    <AskComponent
      onAnswer={(answer) => void conversation.answer(pending.id, answer)}
      pending={pending}
    />
  );
}

/** Como o chat novo nasce: com quem ele conversa ou, livre, o modelo e a conta (nada, sem conta). */
function openingOf(
  subject: Subject | undefined,
  account: string | undefined,
  runtime: Runtime | undefined,
): Opening | undefined {
  if (subject !== undefined) return { subject };
  if (account === undefined || runtime === undefined) return undefined;
  return { connection: account, runtime };
}

/** O pedido que o turno do chat aberto espera a pessoa responder (nenhum). */
function pendingOf(conversation: Conversation): Pending | null {
  const { state } = conversation;
  return state.status === 'ready' ? state.history.pending : null;
}

/**
 * A janela de um chat, entre as janelas da seção: o chat aberto, com a caixa de mensagem presa
 * embaixo. Sem nenhum provedor conectado, ela só dá as boas-vindas e leva às conexões, sem caixa.
 * Sem chat, ela começa um novo: o modelo, o esforço, as aprovações e a conta se escolhem dentro da
 * caixa (lembrados para o próximo), e a primeira mensagem cria o chat e a janela passa a mostrá-lo.
 * O chat novo pode conversar com um agente (que roda com o modelo, o prompt e a conta dele) ou com
 * uma sala (o líder conduz e delega aos outros, como o fluxo da sala prevê).
 * Quando o turno pede algo à pessoa (uma permissão, perguntas), o pedido toma o lugar da caixa.
 */
export function PanelComponent({
  tile,
  crew,
  library,
  onConnect,
}: {
  /** A janela: o chat que ela mostra (nenhum, o começo de um novo) e como ela fecha e cresce. */
  readonly tile: ChatTile;
  /** Os agentes e as salas: com quem um chat novo pode conversar. */
  readonly crew: Crew;
  /** Os chats: criar, apagar e reler a lista (a barra lateral mostra a mesma). */
  readonly library: Library;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
}): ReactElement {
  const wording = useWording();
  const accounts = accountsOf(useConnections().state);
  const opened = tile.chat;
  const editor = useDraft(
    [],
    undefined,
    (accounts ?? []).map((connection) => connection.provider),
  );
  const choices = useChoices(editor, accounts);
  const [subject, setSubject] = useState<Subject>();
  const conversation = useConversation(opened);
  const { session, change } = useSession(opened, conversation, accounts);
  const list = library.state.status === 'ready' ? library.state.chats : [];
  const { account } = choices;
  const shown: Shown = opened === undefined ? blank(accounts) : 'opened';
  const pending = pendingOf(conversation);
  const send = async (message: Message): Promise<AppError | undefined> => {
    if (opened !== undefined)
      return conversation.send(message, opened, change).finally(library.reload);
    const opening = openingOf(subject, account, editor.runtime);
    if (!opening) return { code: 'no-account', message: wording.noAccounts };
    const created = await library.create(opening);
    if (!created.ok) return created.error;
    tile.opened(created.value.id);
    return conversation.send(message, created.value.id).finally(library.reload);
  };
  const composer = boxed(shown) ? (
    <ComposerComponent
      controls={
        <Controls
          fresh={{ editor, choices, crew, subject, onSubject: setSubject }}
          live={session}
          shown={shown}
        />
      }
      disabled={
        opened === undefined ? subject === undefined && account === undefined : change === undefined
      }
      onSend={send}
      onStop={() => void conversation.stop()}
      running={conversation.running}
    />
  ) : undefined;
  return (
    <Window
      centered={shown !== 'opened'}
      follow={shown === 'opened'}
      footer={footerOf(pending, conversation, composer)}
      header={
        <Heading
          chat={openedChat(opened, conversation, list)}
          crew={crew}
          onRemove={(id) => {
            tile.close();
            void library.remove(id);
          }}
          tile={tile}
        />
      }
      moves={tile.moves}
    >
      {library.state.status === 'failed' && <Text tone="danger">{wording.chatsFailed}</Text>}
      <Body conversation={conversation} onConnect={onConnect} shown={shown} />
    </Window>
  );
}
