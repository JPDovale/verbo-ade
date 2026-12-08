import { useState, type ReactElement, type ReactNode } from 'react';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Conversation } from '../hooks/use-conversation.hook';
import { useImages } from '../hooks/use-images.hook';
import { useLineage } from '../hooks/use-lineage.hook';
import type { Thread } from '../hooks/use-thread.hook';
import { useViewer } from '../hooks/use-viewer.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ConversationComponent } from './conversation.component';
import { ThreadComponent, type ThreadPart } from './thread.component';
import { ViewerComponent } from './viewer.component';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';

type History = Extract<Conversation['state'], { status: 'ready' }>['history'];

/**
 * O pedido que espera a pessoa: de que chat ele é, como ele entra no quadro de quem pediu (numa sala)
 * e como ele aparece solto no fim da conversa (dizendo de quem é, quando não é do chat aberto).
 */
export interface Asking {
  readonly chat: string;
  readonly inside: ReactNode;
  readonly outside: ReactNode;
}

/** Uma conversa como entra na tela junto das outras. */
function partOf(history: History, running = history.running): ThreadPart {
  const { chat, events, pending, partial } = history;
  return { chat, events, partial, running, asking: pending !== null };
}

/** O que o chat aberto mostra: só a conversa dele ou, numa sala, as conversas de todos juntas. */
function Talk({
  history,
  running,
  thread,
  crew,
  asking,
}: {
  readonly history: History;
  readonly running: boolean;
  readonly thread: Thread;
  readonly crew: Crew;
  readonly asking: Asking | undefined;
}): ReactElement {
  const { isRoom } = useLineage();
  const { chat, events, partial } = history;
  if (!isRoom(chat, thread.members))
    return (
      <>
        <ConversationComponent
          arriving={partial}
          chat={chat.id}
          events={events}
          running={running && asking === undefined}
        />
        {asking?.outside}
      </>
    );
  const parts = [partOf(history, running), ...thread.histories.map((one) => partOf(one))];
  // Quem pediu está na sala: o pedido vai no quadro dele; senão (um subagente), solto no fim.
  const inRoom = parts.some((part) => part.chat.id === asking?.chat);
  return (
    <>
      <ThreadComponent
        asking={inRoom && asking ? { chat: asking.chat, ask: asking.inside } : undefined}
        caller={thread.caller && partOf(thread.caller)}
        crew={crew}
        onStop={(id) => void thread.stop(id)}
        parts={parts}
      />
      {!inRoom && asking?.outside}
    </>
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

/** O histórico do chat aberto (ou como ele está chegando) e o aviso de conta faltando. */
function Content({
  conversation,
  thread,
  crew,
  asking,
}: {
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly crew: Crew;
  readonly asking: Asking | undefined;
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
      <Talk asking={asking} crew={crew} history={state.history} running={running} thread={thread} />
      {state.history.connection === null && (
        <Text size="small" tone="danger">
          {wording.unlinked}
        </Text>
      )}
    </>
  );
}

/**
 * O conteúdo do chat aberto: o histórico (ou como ele está chegando), numa sala as conversas de todos
 * juntas, o pedido que espera a pessoa no fim e o aviso de conta faltando; as imagens dele abrem no
 * visualizador, por cima da janela.
 */
export function OpenedComponent({
  conversation,
  thread,
  crew,
  asking,
}: {
  readonly conversation: Conversation;
  readonly thread: Thread;
  readonly crew: Crew;
  /** O pedido que espera a pessoa (nenhum): no quadro de quem pediu, ou no fim da conversa. */
  readonly asking?: Asking | undefined;
}): ReactElement {
  return (
    <Viewable conversation={conversation} thread={thread}>
      <Content asking={asking} conversation={conversation} crew={crew} thread={thread} />
    </Viewable>
  );
}
