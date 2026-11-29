import { Fragment, type ReactElement } from 'react';
import type { WindowMoves } from '../../../design-system/patterns/window.pattern';
import { useText } from '../../language/hooks/use-text.hook';
import { SpaceComponent } from '../../projects/components/space.component';
import type { Revision } from '../../projects/hooks/use-revision.hook';
import { useSeats } from '../../projects/hooks/use-seats.hook';
import type { PlanEditor } from '../../rooms/hooks/use-plan.hook';
import type { Connections } from '../../settings/hooks/use-connections.hook';
import type { ChatsSlot, ChatTile } from '../hooks/use-chat-tiles.hook';
import { useCrew, type CrewLibraries } from '../hooks/use-crew.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import type { Context, Tiles } from '../hooks/use-tiles.hook';
import { WindowComponent, type WindowActions } from './window.component';

export interface PaneProps {
  readonly tile: Tiles['columns'][number][number];
  readonly tiles: Tiles;
  /** Os chats e o que esta janela precisa para mostrar um; sem eles, não é uma janela de chat. */
  readonly chat?: { readonly slot: ChatsSlot; readonly tile: ChatTile } | undefined;
  /** Começar um chat (sem chats na seção, as boas-vindas não oferecem). */
  readonly chats: ChatsSlot | undefined;
  readonly editor: DraftEditor;
  readonly plan: PlanEditor;
  readonly connections: Connections['state'];
  readonly connected: boolean;
  readonly revision: Revision;
  readonly moves: WindowMoves | undefined;
  readonly onConnect: () => void;
}

/** De onde vem o que a janela mostra: o projeto dela. */
function placeOf(context: Context): string | undefined {
  if (context.kind === 'mine') return context.slug;
  return 'project' in context ? context.project : undefined;
}

/** Por que os agentes ou as salas não chegaram, se não chegaram. */
function failureOf(text: ReturnType<typeof useText>, crew: CrewLibraries): string | undefined {
  if (crew.library.state.status === 'failed') return text.agentsFailed;
  return crew.roomsLibrary.state.status === 'failed' ? text.roomsFailed : undefined;
}

/** Uma chave que muda quando a janela passa a mostrar outra coisa (a transição recomeça). */
function keyOfShown(context: Context): string {
  return `${context.kind}:${'slug' in context ? context.slug : ''}`;
}

/** Na criação (de um chat, um agente ou uma sala) e na galeria, a escolha do espaço. */
function spaceOf(props: PaneProps): ReactElement | undefined {
  const { id, context } = props.tile;
  const { kind } = context;
  if (kind !== 'new-chat' && kind !== 'new-agent' && kind !== 'new-room' && kind !== 'gallery')
    return undefined;
  return (
    <SpaceComponent
      onChoose={(project) => {
        if (kind === 'new-room') props.plan.leave();
        props.tiles.show(id, { kind, project });
      }}
      place={context.project}
    />
  );
}

/** O que a janela pode pedir à seção: trocar, fechar, criar e o resto, sempre nela mesma. */
function actionsFor(props: PaneProps, crew: CrewLibraries): WindowActions {
  const { tiles, editor } = props;
  const { id, context } = props.tile;
  const project = placeOf(context);
  return {
    show: (next) => tiles.show(id, next),
    close: () => tiles.close(id),
    newAgent: () => {
      editor.restart(crew.agents);
      tiles.show(id, { kind: 'new-agent', project });
    },
    newRoom: () => {
      props.plan.reset(crew.agents[0]?.slug);
      tiles.show(id, { kind: 'new-room', project });
    },
    createAgent: crew.library.create,
    saveAgent: crew.library.save,
    createRoom: crew.roomsLibrary.create,
    removeRoom: (slug) => {
      tiles.close(id);
      void crew.roomsLibrary.remove(slug);
    },
    toggleMaximize: () => tiles.toggleMaximize(id),
    connect: props.onConnect,
    newChat: props.chats && (() => tiles.show(id, { kind: 'new-chat', project })),
    connected: props.connected,
  };
}

/**
 * Uma janela da seção, com os agentes e as salas do lugar dela (cada uma pode ser de um projeto
 * diferente): a de um chat ou a do resto.
 */
export function PaneComponent(props: PaneProps): ReactElement {
  const text = useText();
  const { tile, tiles, chat, revision } = props;
  const project = placeOf(tile.context);
  const crew = useCrew(project, revision);
  const { agents, rooms } = crew;
  const seats = useSeats(project, agents, props.connections, revision);
  const space = spaceOf(props);
  if (chat) {
    const shown = { ...chat.tile, space };
    return <Fragment key="chat">{chat.slot.renderWindow(shown, { agents, rooms })}</Fragment>;
  }
  return (
    <WindowComponent
      key={keyOfShown(tile.context)}
      actions={actionsFor(props, crew)}
      agents={agents}
      context={tile.context}
      editor={props.editor}
      failed={tile.id === tiles.columns[0]?.[0]?.id ? failureOf(text, crew) : undefined}
      loading={
        crew.library.state.status === 'loading' || crew.roomsLibrary.state.status === 'loading'
      }
      maximized={tiles.maximized === tile.id}
      moves={props.moves}
      plan={props.plan}
      project={project}
      rooms={rooms}
      seats={seats}
      space={space}
    />
  );
}
