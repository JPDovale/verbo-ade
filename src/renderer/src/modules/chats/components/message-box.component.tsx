import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Opening, useLibrary } from '../hooks/use-library.hook';
import type { useSession, Session } from '../hooks/use-session.hook';
import type { Conversation, Message } from '../hooks/use-conversation.hook';
import type { Task } from '../hooks/use-task.hook';
import { useLineage } from '../hooks/use-lineage.hook';
import type { Thread } from '../hooks/use-thread.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ComposerComponent } from './composer.component';
import { ControlsComponent, type Setup, type Shown } from './controls.component';
import { WorkspaceComponent } from './workspace.component';
import type { ChatTile, Crew } from '../../agents/hooks/use-chat-tiles.hook';

type Library = ReturnType<typeof useLibrary>;

/** Na sala, o convite da caixa diz para quem a mensagem vai: quem a conduz. */
function useInvitation(chat: Chat | undefined, thread: Thread, crew: Crew): string | undefined {
  const wording = useWording();
  const { isRoom } = useLineage();
  if (!chat?.subject || !isRoom(chat, thread.members)) return undefined;
  const { slug } = chat.subject;
  return wording.messageTo(crew.agents.find((agent) => agent.slug === slug)?.name ?? slug);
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

/** Desarquivar a conversa aberta, junto da caixa: só a arquivada tem o botão. */
function Unarchive({ task }: { readonly task: Task | undefined }): ReactElement | null {
  const wording = useWording();
  if (!task?.archived) return null;
  return (
    <Button icon="unarchive" onPress={() => task.onArchive(false)} variant="secondary">
      {wording.unarchiveChat}
    </Button>
  );
}

/** Como o chat novo nasce: o modelo e a conta escolhidos (nada, sem conta). */
function openingOf(account: string | undefined, runtime: Runtime | undefined): Opening | undefined {
  if (account === undefined || runtime === undefined) return undefined;
  return { connection: account, runtime };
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
 * escolhido nela (num projeto, a pasta dele ou uma worktree). Numa sala, o convite dela diz quem
 * recebe a mensagem. A conversa arquivada não recebe mensagem: a caixa diz por que e oferece
 * desarquivar.
 */
export function MessageBoxComponent({
  tile,
  shown,
  fresh,
  live,
  change,
  conversation,
  library,
  current,
  thread,
  crew,
  task,
}: {
  readonly tile: ChatTile;
  readonly shown: Shown;
  readonly fresh: Setup;
  readonly live: Session | undefined;
  readonly change: ReturnType<typeof useSession>['change'];
  readonly conversation: Conversation;
  readonly library: Library;
  readonly current: Chat | undefined;
  readonly thread: Thread;
  readonly crew: Crew;
  /** A tarefa do chat aberto (nenhuma, no chat novo). */
  readonly task: Task | undefined;
}): ReactElement {
  const wording = useWording();
  const invitation = useInvitation(current, thread, crew);
  const [place, setPlace] = useState('');
  const { chat: opened, project } = tile;
  const { account } = fresh.choices;
  const archived = task?.archived === true;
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
      chat={opened}
      controls={
        <>
          <ControlsComponent fresh={fresh} live={live} shown={shown} workspace={workspace} />
          <Unarchive task={task} />
        </>
      }
      disabled={archived || (opened === undefined ? account === undefined : change === undefined)}
      locked={archived}
      onSend={send}
      onSteer={conversation.steer}
      onStop={() => void conversation.stop()}
      placeholder={archived ? wording.archivedComposer : invitation}
      running={conversation.running}
    />
  );
}
