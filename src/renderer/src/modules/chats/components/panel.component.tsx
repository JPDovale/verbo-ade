import type { ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Chat, Pending } from '../../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import type { useLibrary } from '../hooks/use-library.hook';
import { useChoices } from '../hooks/use-choices.hook';
import { useSession } from '../hooks/use-session.hook';
import { useConversation, type Conversation } from '../hooks/use-conversation.hook';
import type { Activity } from '../hooks/use-activity.hook';
import { usePresence } from '../hooks/use-presence.hook';
import { useThread, type Thread } from '../hooks/use-thread.hook';
import { useHelpers } from '../hooks/use-helpers.hook';
import { useStatus } from '../hooks/use-status.hook';
import { useTask } from '../hooks/use-task.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AskComponent } from './ask.component';
import { BenchComponent } from './bench.component';
import type { Shown } from './controls.component';
import { HeadingComponent } from './heading.component';
import { MemberAskComponent } from './member-ask.component';
import { MessageBoxComponent } from './message-box.component';
import { OpenedComponent, type Asking } from './opened.component';
import { StarterComponent } from './starter.component';
import { WelcomeComponent } from './welcome.component';
import type { ChatTile, Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useDraft } from '../../agents/hooks/use-draft.hook';

type Library = ReturnType<typeof useLibrary>;

/** Sem saber o que os chats fazem: nenhum trabalhando, esperando ou não lido. */
const QUIET: Activity = { working: [], asking: [], approving: [], unread: [] };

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
    <OpenedComponent
      asking={askOf({ conversation, thread, crew })}
      conversation={conversation}
      crew={crew}
      thread={thread}
    />
  );
}

/** O pedido que o turno do chat aberto espera a pessoa responder (nenhum). */
function pendingOf(conversation: Conversation): Pending | null {
  const { state } = conversation;
  return state.status === 'ready' ? state.history.pending : null;
}

/**
 * O pedido que espera a pessoa (do chat aberto ou, depois, de um agente que trabalha para ele): numa
 * sala, no quadro de quem pediu; senão, no fim da conversa. Respondido, fica gravado na conversa.
 */
function askOf({
  conversation,
  thread,
  crew,
}: {
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly crew: Crew;
}): Asking | undefined {
  const pending = pendingOf(conversation);
  const { state } = conversation;
  if (pending && state.status === 'ready') {
    const ask = (
      <AskComponent
        onAnswer={(answer) => void conversation.answer(pending.id, answer)}
        pending={pending}
      />
    );
    return { chat: state.history.chat.id, inside: ask, outside: ask };
  }
  if (!thread.asking) return undefined;
  const { chat, pending: asked } = thread.asking;
  return {
    chat: chat.id,
    inside: (
      <AskComponent
        onAnswer={(answer) => void thread.answer(chat.id, asked.id, answer)}
        pending={asked}
      />
    ),
    outside: <MemberAskComponent asking={thread.asking} crew={crew} thread={thread} />,
  };
}

/** Embaixo da janela, a caixa de mensagem; some enquanto um pedido espera a pessoa na conversa. */
function footerOf(
  conversation: Conversation,
  thread: Thread,
  composer: ReactElement | undefined,
): ReactElement | undefined {
  return pendingOf(conversation) || thread.asking ? undefined : composer;
}

/**
 * A janela de um chat, entre as janelas da seção: o chat aberto, com a caixa de mensagem presa
 * embaixo. Sem nenhum provedor conectado, ela só dá as boas-vindas e leva às conexões, sem caixa.
 * Sem chat, ela começa um novo: o modelo, o esforço, as aprovações e a conta se escolhem dentro da
 * caixa (lembrados para o próximo), e a primeira mensagem cria o chat e a janela passa a mostrá-lo.
 * Os agentes e as salas não se escolhem aqui: o próprio chat os chama quando a tarefa pede. Cada
 * chamada abre uma conversa com eles, que aparece aqui mesmo, junto, como uma conversa entre vários.
 * Os subagentes não entram nela: aparecem como processos, e cada um abre o próprio chat ao lado.
 * Quando o turno pede algo à pessoa (uma permissão, perguntas), o pedido entra no fim da conversa,
 * como mais uma fala do agente, e a caixa some até a resposta. Num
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
  const providers = (accounts ?? []).map((connection) => connection.provider);
  const editor = useDraft([], undefined, providers);
  // Um chat novo à mostra relê as últimas escolhas: a troca feita em outra janela já vem nele.
  const choices = useChoices(editor, accounts, opened === undefined && tile.shown);
  // Quem pediu a tarefa pode mandar mais trabalho ao chat aberto: aí ele é relido.
  // Só conta como lido o chat que a pessoa vê: a aba dele à mostra, com o app em primeiro plano.
  const watching = usePresence() && tile.shown;
  const conversation = useConversation(opened, watching);
  const { session, change } = useSession(opened, conversation, accounts);
  const list = library.state.status === 'ready' ? library.state.chats : [];
  const thread = useThread(opened, list, activity, { watching });
  const shown: Shown = opened === undefined ? blank(accounts) : 'opened';
  const current = openedChat(opened, conversation, list);
  const listed = list.find((one) => one.id === opened);
  const statuses = useStatus();
  const taskOf = useTask({ statusOf: statuses, library, closeChats: tile.closeChats });
  const task = listed && taskOf(listed, [...thread.members, ...thread.helpers]);
  const statusOf = (chat: Chat) => statuses(chat).status;
  const { Provider: Helping } = useHelpers();
  const composer = boxed(shown) ? (
    <MessageBoxComponent
      change={change}
      conversation={conversation}
      crew={crew}
      current={current}
      fresh={{ editor, choices }}
      library={library}
      live={session}
      shown={shown}
      thread={thread}
      tile={tile}
    />
  ) : undefined;
  return (
    <Window
      anchor={opened}
      aside={<BenchComponent {...{ conversation, crew, list, pulls, tile }} />}
      centered={shown !== 'opened'}
      follow={shown === 'opened'}
      footer={footerOf(conversation, thread, composer)}
      reading
      header={
        <HeadingComponent chat={current} crew={crew} task={task} thread={thread} tile={tile} />
      }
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
