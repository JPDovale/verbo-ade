import { Fragment, useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import type { WindowMoves } from '../../../design-system/patterns/window.pattern';
import { useText } from '../../language/hooks/use-text.hook';
import { SpaceComponent } from '../../projects/components/space.component';
import type { Scope } from '../../browser/hooks/use-tabs.hook';
import type { Revision } from '../../projects/hooks/use-revision.hook';
import { useSeats } from '../../projects/hooks/use-seats.hook';
import type { PlanEditor } from '../../rooms/hooks/use-plan.hook';
import type { Connections } from '../../settings/hooks/use-connections.hook';
import type { ChatsSlot, ChatTile, Crew } from '../hooks/use-chat-tiles.hook';
import { useCrew, type CrewLibraries } from '../hooks/use-crew.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useLabel, type Label, type Names } from '../hooks/use-label.hook';
import type { Context, Tab, Tiles } from '../hooks/use-tiles.hook';
import { WindowComponent, type WindowActions } from './window.component';

export interface PaneProps {
  /** A aba que esta janela mostra. */
  readonly tab: Tab;
  /** A janela (o quadro) da aba. */
  readonly frame: string;
  readonly tiles: Tiles;
  /** Conta o nome e o ícone da aba (para a faixa das abas da janela). */
  readonly onLabel?: ((label: Label) => void) | undefined;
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
  /** O contexto da mesa desta janela (`''`, a Pessoal; um projeto, a raiz). */
  readonly context: string;
  /** O navegador do contexto atual (a janela do navegador mostra só as abas dele). */
  readonly browser: Scope;
}

/** De onde vem o que a janela mostra: o projeto dela. */
function placeOf(context: Context): string | undefined {
  if (['mine', 'commands', 'tests'].includes(context.kind) && 'slug' in context)
    return context.slug;
  return 'project' in context ? context.project : undefined;
}

/** Por que os agentes ou as salas não chegaram, se não chegaram. */
function failureOf(text: ReturnType<typeof useText>, crew: CrewLibraries): string | undefined {
  if (crew.library.state.status === 'failed') return text.agentsFailed;
  return crew.roomsLibrary.state.status === 'failed' ? text.roomsFailed : undefined;
}

/** Na galeria, as conversas arquivadas do lugar; abrir uma a põe numa aba. */
function archivedOf(
  props: PaneProps,
  project: string | undefined,
  crew: Crew,
): ((folders: readonly (string | undefined)[]) => ReactNode) | undefined {
  const render = props.chats?.renderArchived;
  if (props.tab.context.kind !== 'gallery' || !render) return undefined;
  return (folders) =>
    render({
      folders,
      crew,
      open: (id) => props.tiles.open({ kind: 'chat', slug: id, project }),
    });
}

/** Os nomes próprios do que a aba mostra: o do agente, o da sala, o título do chat. */
function namesOf(context: Context, crew: CrewLibraries, chats: ChatsSlot | undefined): Names {
  if (context.kind === 'agent')
    return { agent: crew.agents.find(({ slug }) => slug === context.slug)?.name };
  if (context.kind === 'room')
    return { room: crew.rooms.find(({ slug }) => slug === context.slug)?.name };
  return context.kind === 'chat' ? { chat: chats?.titleOf?.(context.slug) } : {};
}

/** Uma chave que muda quando a janela passa a mostrar outra coisa (a transição recomeça). */
function keyOfShown(context: Context): string {
  return `${context.kind}:${'slug' in context ? context.slug : ''}`;
}

/**
 * Na criação de um agente ou de uma sala, a escolha do espaço. O chat novo não tem: ele é do lugar
 * de onde foi aberto, e só escolhe, na caixa de mensagem, a pasta do projeto ou uma worktree. A
 * galeria também não: ela é do lugar de onde foi aberta.
 */
function spaceOf(props: PaneProps): ReactElement | undefined {
  const { id, context } = props.tab;
  const { kind } = context;
  if (kind !== 'new-agent' && kind !== 'new-room') return undefined;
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

/** O que a janela pode pedir à seção: trocar, fechar, criar e o resto, sempre na aba dela. */
function actionsFor(props: PaneProps, crew: CrewLibraries): WindowActions {
  const { tiles, editor } = props;
  const { id, context } = props.tab;
  const project = placeOf(context);
  return {
    show: (next) => tiles.show(id, next),
    open: tiles.open,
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
    toggleMaximize: tiles.single ? undefined : () => tiles.toggleMaximize(props.frame),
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
  const { tab, tiles, chat, revision } = props;
  const project = placeOf(tab.context);
  const crew = useCrew(project, revision);
  const { agents, rooms } = crew;
  const seats = useSeats(project, agents, props.connections, revision);
  const space = spaceOf(props);
  const { label: name, icon } = useLabel()(tab.context, namesOf(tab.context, crew, props.chats));
  const tell = useRef(props.onLabel);
  useEffect(() => {
    tell.current = props.onLabel;
  });
  // A aba conta de novo só quando o nome ou o ícone mudam.
  useEffect(() => {
    tell.current?.({ label: name, icon });
  }, [name, icon]);
  if (chat)
    return <Fragment key="chat">{chat.slot.renderWindow(chat.tile, { agents, rooms })}</Fragment>;
  return (
    <WindowComponent
      key={keyOfShown(tab.context)}
      actions={actionsFor(props, crew)}
      agents={agents}
      browser={props.browser}
      contextKey={props.context}
      context={tab.context}
      editor={props.editor}
      failed={tab.id === tiles.columns[0]?.[0]?.active ? failureOf(text, crew) : undefined}
      loading={
        crew.library.state.status === 'loading' || crew.roomsLibrary.state.status === 'loading'
      }
      maximized={tiles.maximized === props.frame}
      moves={props.moves}
      plan={props.plan}
      archived={archivedOf(props, project, { agents, rooms })}
      faceOf={(requester) => props.chats?.renderFace?.(requester, { agents, rooms })}
      project={project}
      rooms={rooms}
      seats={seats}
      space={space}
    />
  );
}
