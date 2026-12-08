import type { ReactElement } from 'react';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Conversation } from '../hooks/use-conversation.hook';
import { useLineage } from '../hooks/use-lineage.hook';
import { usePull } from '../hooks/use-pull.hook';
import { FaceComponent } from './face.component';
import type { ChatTile, Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useRuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { ContextDockComponent } from '../../projects/components/context-dock.component';
import { DockComponent } from '../../projects/components/dock.component';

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
 * A seção lateral do chat aberto: a janela de contexto de cada agente da conversa e, num projeto, os
 * sandboxes e os testes de onde ele trabalha (a cópia da tarefa, ou o projeto) e, num chat de agente
 * ou de sala, os dos agentes que ele chamou, e o PR da branch dele, lido agora enquanto a seção aparece.
 */
export function BenchComponent({
  conversation,
  crew,
  list,
  tile,
}: {
  readonly conversation: Conversation;
  readonly crew: Crew;
  readonly list: readonly Chat[];
  readonly tile: ChatTile;
}): ReactElement | null {
  const { state } = conversation;
  const { nameOf: harnessName } = useRuntimeLabel();
  const { benchedWith, contextsOf } = useLineage();
  const opened = state.status === 'ready' ? state.history.chat : undefined;
  const pull = usePull(opened?.id ?? '', opened?.project !== undefined);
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
      pull={pull}
      since={chats.map((one) => one.createdAt).toSorted()[0]}
    />
  );
}
