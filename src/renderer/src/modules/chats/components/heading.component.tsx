import type { ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Thread } from '../hooks/use-thread.hook';
import type { Task } from '../hooks/use-task.hook';
import { useWording } from '../hooks/use-wording.hook';
import { FaceComponent } from './face.component';
import type { ChatTile, Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useText } from '../../language/hooks/use-text.hook';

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

/**
 * O cabeçalho da janela de um chat: o chat aberto (a marca do provedor ou a da sala, o título, o
 * modelo, as ações da tarefa e apagar) ou o chat novo, e os botões da janela.
 */
export function HeadingComponent({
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
