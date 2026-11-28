import { Fragment, type ReactElement } from 'react';
import type { Provider } from '../../../../../shared/schemas/connection.schema';
import { Area } from '../../../design-system/primitives/area.primitive';
import { Splitter } from '../../../design-system/primitives/splitter.primitive';
import { EntryComponent as BrowserEntry } from '../../browser/components/entry.component';
import { useDriven } from '../../browser/hooks/use-driven.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { PlaceComponent } from '../../projects/components/place.component';
import { useSeats } from '../../projects/hooks/use-seats.hook';
import { useLibrary as useRooms } from '../../rooms/hooks/use-library.hook';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useDraft } from '../hooks/use-draft.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { useChatTiles, type ChatsSlot } from '../hooks/use-chat-tiles.hook';
import { useMoves } from '../hooks/use-moves.hook';
import { useTiles, type Context, type Tiles } from '../hooks/use-tiles.hook';
import { SidebarComponent } from './sidebar.component';
import { WindowComponent, type WindowActions } from './window.component';

/** A escala dos tamanhos: as frações viram pesos de 1 a 48. */
const SCALE = 48;

/** Os provedores com conta conectada (nenhum enquanto as contas não chegaram). */
function providersOf(state: ReturnType<typeof useConnections>['state']): Provider[] {
  return state.status === 'ready' ? state.connections.map((connection) => connection.provider) : [];
}

/** Por que os agentes ou as salas não chegaram, se não chegaram. */
function failureOf(
  text: ReturnType<typeof useText>,
  agents: string,
  rooms: string,
): string | undefined {
  if (agents === 'failed') return text.agentsFailed;
  return rooms === 'failed' ? text.roomsFailed : undefined;
}

type Tile = Tiles['columns'][number][number];

/**
 * As janelas em colunas: cada coluna e cada janela do tamanho que lhe cabe, e entre elas as divisas
 * que, arrastadas, trocam o espaço entre as vizinhas.
 */
function TilesView({
  tiles,
  children,
}: {
  readonly tiles: Tiles;
  readonly children: (tile: Tile) => ReactElement;
}): ReactElement {
  const text = useText();
  return (
    <Area direction="row" weight={SCALE}>
      {tiles.columns.map((column, index) => (
        <Fragment key={column.map((tile) => tile.id).join('|')}>
          {index > 0 && (
            <Splitter
              label={text.resize}
              onResize={(fraction) => tiles.resizeColumn(index - 1, fraction)}
              orientation="vertical"
            />
          )}
          <Area weight={SCALE * (tiles.widths[index] ?? 1)}>
            {column.map((tile, row) => (
              <Fragment key={tile.id}>
                {row > 0 && (
                  <Splitter
                    label={text.resize}
                    onResize={(fraction) =>
                      tiles.resizeRow(column[row - 1]?.id ?? tile.id, fraction)
                    }
                    orientation="horizontal"
                  />
                )}
                <Area weight={SCALE * tiles.heightOf(tile.id)}>{children(tile)}</Area>
              </Fragment>
            ))}
          </Area>
        </Fragment>
      ))}
    </Area>
  );
}

/** Uma chave que muda quando a janela passa a mostrar outra coisa (a transição recomeça). */
function keyOf(id: string, context: Context): string {
  return `${id}:${context.kind}:${'slug' in context ? context.slug : ''}`;
}

/** O que as ações de uma janela usam: as janelas, o rascunho, as bibliotecas e as conexões. */
interface Deps {
  readonly tiles: Tiles;
  readonly editor: ReturnType<typeof useDraft>;
  readonly library: ReturnType<typeof useLibrary>;
  readonly roomsLibrary: ReturnType<typeof useRooms>;
  readonly onConnect: () => void;
  readonly chats: ChatsSlot | undefined;
  readonly connected: boolean;
  readonly onProject: ((project: string | undefined) => void) | undefined;
}

/** O que uma janela pode pedir à seção: trocar, fechar, criar e o resto, sempre na própria janela. */
function actionsFor(id: string, deps: Deps): WindowActions {
  const { tiles, editor, library, roomsLibrary } = deps;
  return {
    show: (context) => tiles.show(id, context),
    close: () => tiles.close(id),
    newAgent: () => {
      editor.restart();
      tiles.show(id, { kind: 'new-agent' });
    },
    createAgent: library.create,
    saveAgent: library.save,
    createRoom: roomsLibrary.create,
    removeRoom: (slug) => {
      tiles.close(id);
      void roomsLibrary.remove(slug);
    },
    toggleMaximize: () => tiles.toggleMaximize(id),
    connect: deps.onConnect,
    newChat: deps.chats && (() => tiles.show(id, { kind: 'new-chat' })),
    connected: deps.connected,
    select: deps.onProject,
  };
}

/**
 * O topo da barra: o seletor de onde se trabalha (sem quem troque, nenhum), com quantos agentes do
 * projeto esperam uma conta, e o navegador embutido, que abre a janela dele.
 */
function placeOf(
  tiles: Tiles,
  project: string | undefined,
  onProject: ((project: string | undefined) => void) | undefined,
  pending: number,
): ReactElement {
  const browsing = tiles.columns.flat().some((tile) => tile.context.kind === 'browser');
  return (
    <>
      {onProject && (
        <PlaceComponent
          onOpen={tiles.open}
          onSelect={onProject}
          pending={pending}
          project={project}
        />
      )}
      <BrowserEntry active={browsing} onOpen={() => tiles.open({ kind: 'browser' })} />
    </>
  );
}

/**
 * Os começos da barra: um agente novo (que só recomeça o rascunho se ele não estava aberto) e uma
 * sala nova (sem agentes, começa por um agente).
 */
function creatorsOf({
  tiles,
  editor,
  plan,
  agents,
  has,
}: {
  readonly tiles: Tiles;
  readonly editor: ReturnType<typeof useDraft>;
  readonly plan: ReturnType<typeof usePlan>;
  readonly agents: readonly { readonly slug: string }[];
  readonly has: (kind: Context['kind']) => boolean;
}): { readonly newAgent: () => void; readonly newRoom: () => void } {
  const newAgent = (): void => {
    if (!has('new-agent')) editor.restart();
    tiles.open({ kind: 'new-agent' });
  };
  const newRoom = (): void => {
    if (agents.length === 0) return newAgent();
    if (!has('new-room')) plan.reset(agents[0]?.slug);
    return tiles.open({ kind: 'new-room' });
  };
  return { newAgent, newRoom };
}

/** O que a seção recebe do app. */
export interface PanelProps {
  readonly collapsed: boolean;
  /** Leva às conexões das configurações (criar um agente pede um provedor conectado). */
  readonly onConnect: () => void;
  readonly random?: (() => number) | undefined;
  /** Os chats, na barra e nas janelas (sem eles, só agentes e salas). */
  readonly chats?: ChatsSlot | undefined;
  /** O projeto escolhido (a raiz dele): os agentes e as salas são os da `.verbo` dele. */
  readonly project?: string | undefined;
  /** Troca de projeto (sem um, a pasta pessoal); sem quem troque, a barra não mostra o seletor. */
  readonly onProject?: ((project: string | undefined) => void) | undefined;
}

/**
 * A seção Agentes, em quadros flutuantes: a barra lateral (os agentes e as salas), que pode ser
 * recolhida, e as janelas, em colunas lado a lado. Começa numa janela só, nas boas-vindas; abrir pela
 * barra troca o que uma janela mostra (ou abre outra ao lado), e segurar o cabeçalho de uma janela e
 * soltar sobre outra a leva para o lado que acender. O navegador embutido abre numa janela à parte,
 * pela barra ou sozinho, quando um agente começa a mexer nele.
 */
export function PanelComponent({
  collapsed,
  onConnect,
  random,
  chats,
  project,
  onProject,
}: PanelProps): ReactElement {
  const text = useText();
  const library = useLibrary(project);
  const roomsLibrary = useRooms(project);
  const agents = library.state.status === 'ready' ? library.state.agents : [];
  const rooms = roomsLibrary.state.status === 'ready' ? roomsLibrary.state.rooms : [];
  const connections = useConnections().state;
  const providers = providersOf(connections);
  const seats = useSeats(project, agents, connections);
  const editor = useDraft(agents, random, providers);
  const plan = usePlan(rooms);
  const tiles = useTiles();
  const movesOf = useMoves(tiles.move);
  const contexts = tiles.columns.flat().map((tile) => tile.context);
  const has = (kind: Context['kind']): boolean => contexts.some((context) => context.kind === kind);
  const failed = failureOf(text, library.state.status, roomsLibrary.state.status);
  const connected = connections.status !== 'ready' || providers.length > 0;
  const deps = { tiles, editor, library, roomsLibrary, onConnect, chats, connected };
  const actionsOf = (id: string): WindowActions => actionsFor(id, { ...deps, onProject });
  const many = contexts.length > 1;
  const chatTiles = useChatTiles(tiles, many ? movesOf : undefined);
  // Um agente começou a mexer no navegador: a janela dele abre, para a pessoa acompanhar.
  useDriven(() => tiles.open({ kind: 'browser' }));
  const { newAgent, newRoom } = creatorsOf({ tiles, editor, plan, agents, has });
  return (
    <>
      <SidebarComponent
        agents={agents}
        collapsed={collapsed || tiles.maximized !== undefined}
        draft={has('new-agent') ? editor.draft : undefined}
        onNewAgent={newAgent}
        onNewRoom={newRoom}
        onOpen={(item) => tiles.open(item)}
        opened={contexts}
        pending={seats.pending}
        plan={has('new-room') ? plan.plan : undefined}
        rooms={rooms}
        place={placeOf(tiles, project, onProject, seats.pending.length)}
        top={chats?.renderSection(chatTiles.opened, chatTiles.open, { agents, rooms })}
      />
      <TilesView tiles={tiles}>
        {(tile) => {
          const shown = chatTiles.tileOf(tile);
          if (shown && chats)
            return (
              <Fragment key={`${tile.id}:chat`}>
                {chats.renderWindow(shown, { agents, rooms })}
              </Fragment>
            );
          return (
            <WindowComponent
              actions={actionsOf(tile.id)}
              agents={agents}
              context={tile.context}
              editor={editor}
              failed={tile.id === tiles.columns[0]?.[0]?.id ? failed : undefined}
              key={keyOf(tile.id, tile.context)}
              maximized={tiles.maximized === tile.id}
              seats={seats}
              moves={many ? movesOf(tile.id) : undefined}
              plan={plan}
              project={project}
              rooms={rooms}
            />
          );
        }}
      </TilesView>
    </>
  );
}
