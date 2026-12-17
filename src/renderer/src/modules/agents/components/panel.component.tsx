import { Fragment, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import type { Provider } from '../../../../../shared/schemas/connection.schema';
import { Area } from '../../../design-system/primitives/area.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Splitter } from '../../../design-system/primitives/splitter.primitive';
import { useDriven } from '../../browser/hooks/use-driven.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { PlaceComponent } from '../../projects/components/place.component';
import type { Place } from '../../projects/hooks/use-place.hook';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import { useWording } from '../../projects/hooks/use-wording.hook';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import { useChatTiles, type ChatsSlot } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';
import type { Desk, Parked } from '../hooks/use-desk.hook';
import { useDraft } from '../hooks/use-draft.hook';
import type { Label } from '../hooks/use-label.hook';
import { useMoves, type Dragging, type Moves } from '../hooks/use-moves.hook';
import { useTiles, type Context, type Tab, type Tile, type Tiles } from '../hooks/use-tiles.hook';
import { GroupComponent } from './group.component';
import { PaneComponent, type PaneProps } from './pane.component';
import { TabsComponent, type TabsComponentProps } from './tabs.component';

/** Os provedores com conta conectada (nenhum enquanto as contas não chegaram). */
function providersOf(state: ReturnType<typeof useConnections>['state']): Provider[] {
  return state.status === 'ready' ? state.connections.map((connection) => connection.provider) : [];
}

/** A escala dos tamanhos: as frações viram pesos de 1 a 48. */
const SCALE = 48;

/** O que cada aba recebe da janela dela: como a janela se move e como contar o nome da aba. */
interface Framing {
  readonly moves: Moves | undefined;
  readonly onLabel: (label: Label) => void;
}

/** Os nomes que as abas contaram: guardar um, ler todos e assinar as mudanças. */
interface Labels {
  readonly tell: (tab: string, label: Label) => void;
  readonly read: () => Readonly<Record<string, Label>>;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * O nome e o ícone guardados de cada aba, que só mudam quando a aba conta outros. Ficam fora do
 * estado das janelas: uma aba que conta o nome (a que acabou de abrir) rende de novo só as faixas das
 * abas, que o assinam, e não as janelas que já estavam abertas.
 */
function useLabels(): Labels {
  const [labels] = useState((): Labels => {
    const told: { current: Readonly<Record<string, Label>> } = { current: {} };
    const listeners = new Set<() => void>();
    return {
      tell: (tab, label) => {
        const known = told.current[tab];
        if (known?.label === label.label && known.icon === label.icon) return;
        told.current = { ...told.current, [tab]: label };
        listeners.forEach((listener) => listener());
      },
      read: () => told.current,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    };
  });
  return labels;
}

/** A faixa das abas de uma janela, com os nomes que elas contaram: relida quando um deles muda. */
function LabeledTabs({
  labels,
  ...props
}: Omit<TabsComponentProps, 'labels'> & { readonly labels: Labels }): ReactElement {
  const told = useSyncExternalStore(labels.subscribe, labels.read);
  return <TabsComponent {...props} labels={told} />;
}

/**
 * As janelas em colunas: cada coluna e cada janela do tamanho que lhe cabe, e entre elas as divisas
 * que, arrastadas, trocam o espaço entre as vizinhas. Cada janela tem todas as suas abas montadas, só
 * a da vez à mostra (as outras guardam o que tinham), e a faixa delas, mesmo com uma só; com uma
 * janela sozinha (a maximizada, ou a do modo foco, sem divisas), as outras também ficam montadas,
 * escondidas. A largura do palco vai para as janelas decidirem se cabe mais uma.
 */
function TilesView({
  tiles,
  dragging,
  markOf,
  hidden,
  still,
  children,
}: {
  readonly tiles: Tiles;
  /** Escondida, mas montada: a mesa de outro contexto. */
  readonly hidden: boolean;
  /** Os quadros que nascem agora nascem parados, sem a entrada (a mesa chegando de uma troca). */
  readonly still: boolean;
  /** Arrastar janelas e abas (sem ele, com uma aba só, nada se arrasta). */
  readonly dragging: Dragging | undefined;
  /** O sinal do estado do que cada aba mostra, na faixa das abas. */
  readonly markOf: (context: Context) => ReactNode;
  readonly children: (tab: Tab, tile: Tile, framing: Framing) => ReactElement;
}): ReactElement {
  const text = useText();
  const labels = useLabels();
  const { alone } = tiles;
  const split = alone === undefined;
  // Toda janela tem a faixa das abas, mesmo com uma só: o que ela mostra tem o mesmo ícone e nome.
  // No modo foco, a da janela sozinha mostra as abas de todas: é por ela que se troca de janela.
  const movesOf = (tile: Tile): Moves => ({
    ...dragging?.window(tile.id),
    tabs: (
      <LabeledTabs
        dragging={dragging}
        labels={labels}
        markOf={markOf}
        tile={tiles.single && tile.id === alone ? { ...tile, tabs: tiles.tabs } : tile}
        tiles={tiles}
      />
    ),
    onFocus: () => tiles.focus(tile.id),
  });
  return (
    <Area direction="row" hidden={hidden} onSize={tiles.measure} weight={SCALE}>
      {tiles.columns.map((column, index) => (
        // A coluna é a da primeira janela: abrir ou fechar outra nela não remonta as que ficam.
        <Fragment key={column[0]?.id ?? index}>
          {index > 0 && split && (
            <Splitter
              label={text.resize}
              onResize={(fraction) => tiles.resizeColumn(index - 1, fraction)}
              orientation="vertical"
            />
          )}
          <Area
            hidden={!split && !column.some((tile) => tile.id === alone)}
            weight={SCALE * (tiles.widths[index] ?? 1)}
          >
            {column.map((tile, row) => (
              <Fragment key={tile.id}>
                {row > 0 && split && (
                  <Splitter
                    label={text.resize}
                    onResize={(fraction) =>
                      tiles.resizeRow(column[row - 1]?.id ?? tile.id, fraction)
                    }
                    orientation="horizontal"
                  />
                )}
                <Area
                  frame
                  hidden={!split && tile.id !== alone}
                  still={still}
                  weight={SCALE * tiles.heightOf(tile.id)}
                >
                  {tile.tabs.map((tab) => (
                    <Area hidden={tab.id !== tile.active} key={tab.id} weight={SCALE}>
                      {children(tab, tile, {
                        moves: movesOf(tile),
                        onLabel: (label) => labels.tell(tab.id, label),
                      })}
                    </Area>
                  ))}
                </Area>
              </Fragment>
            ))}
          </Area>
        </Fragment>
      ))}
    </Area>
  );
}

/**
 * A chave de uma aba: muda quando ela passa a ser de outro projeto, para não mostrar, enquanto
 * relê, os agentes do anterior. Os chats e as criações ficam: trocar o espaço de algo que está sendo
 * criado não pode apagar o que já foi escrito.
 */
function keyOf(id: string, context: Context): string {
  if (context.kind === 'chat' || context.kind === 'new-chat') return `${id}:chat`;
  // A criação fica na mesma chave da pasta pessoal: vinda das boas-vindas, já tem os agentes dela.
  if (context.kind === 'new-agent' || context.kind === 'new-room') return `${id}:`;
  return `${id}:${'project' in context ? (context.project ?? '') : ''}`;
}

/** O lugar do rascunho aberto (o do agente ou o da sala); sem rascunho, a pasta pessoal. */
function draftPlace(contexts: readonly Context[], kind: 'new-agent' | 'new-room') {
  const draft = contexts.find((context) => context.kind === kind);
  return draft && 'project' in draft ? draft.project : undefined;
}

/** O que cada janela recebe da seção, igual em todas as mesas. */
type Shared = Omit<
  PaneProps,
  'tab' | 'frame' | 'tiles' | 'onLabel' | 'chat' | 'moves' | 'context' | 'browser'
>;

/**
 * A mesa de um contexto aberto nesta sessão, montada para guardar o que cada janela tem (o texto não
 * enviado de um chat, por exemplo): só a do contexto atual aparece; nas outras, nenhum chat conta como
 * visto e a janela do navegador não existe (ela poria a página na área da mesa atual).
 */
function ParkedComponent({
  parked,
  present,
  still,
  dragging,
  shared,
  desk,
}: {
  readonly parked: Parked;
  /** É a mesa do contexto atual, a que aparece. */
  readonly present: boolean;
  /** Os quadros que nascem agora nascem parados (a mesa chegando de uma troca de máquina). */
  readonly still: boolean;
  readonly dragging: Dragging | undefined;
  readonly shared: Shared;
  readonly desk: Desk;
}): ReactElement {
  const tiles = useTiles(parked.state, parked.dispatch, desk.focused);
  const chatTiles = useChatTiles(tiles);
  const { chats } = shared;
  return (
    <TilesView
      dragging={present ? dragging : undefined}
      hidden={!present}
      markOf={(context) => context.kind === 'chat' && chats?.renderMark?.(context.slug)}
      still={still}
      tiles={tiles}
    >
      {(tab, tile, { moves, onLabel }) => {
        if (!present && tab.context.kind === 'browser') return <></>;
        const shown = chatTiles.tileOf(tab, tile.id, moves, present);
        return (
          <PaneComponent
            {...shared}
            browser={desk.browser}
            chat={shown && chats ? { slot: chats, tile: shown } : undefined}
            context={parked.key}
            frame={tile.id}
            key={keyOf(tab.id, tab.context)}
            moves={moves}
            onLabel={onLabel}
            tab={tab}
            tiles={tiles}
          />
        );
      }}
    </TilesView>
  );
}

/** O que a seção recebe do app. */
export interface PanelProps {
  readonly collapsed: boolean;
  /** O contexto (a pasta pessoal ou um projeto) escolhido na faixa da barra de título: o que a barra mostra. */
  readonly place: Place;
  /** As mesas de janelas, uma por contexto (de quem monta a seção). */
  readonly desk: Desk;
  /** Leva às conexões das configurações (criar um agente pede um provedor conectado). */
  readonly onConnect: () => void;
  readonly random?: (() => number) | undefined;
  /** Os chats, na barra e nas janelas (sem eles, só agentes e salas). */
  readonly chats?: ChatsSlot | undefined;
  /**
   * A seção nasceu com a árvore de uma máquina que chegou por uma troca de foco: enquanto o lugar
   * dela carrega, os quadros da mesa nascem parados (só reaparecem, na mesma caixa); uma janela que
   * a pessoa abre depois entra como sempre.
   */
  readonly arrived?: boolean | undefined;
}

/**
 * Um agente mexeu no navegador: do contexto atual, a janela do navegador abre, para a pessoa
 * acompanhar (no modo foco, numa aba por trás, sem trocar o que está à mostra); de outro contexto,
 * a aba dele ganha o sinal; de dono desconhecido ou de nenhum contexto, nada.
 */
function useFollow(desk: Desk): void {
  useDriven((chat) => {
    const owner = chat === null ? undefined : desk.chatOwner(chat);
    if (typeof owner !== 'string') return;
    if (owner === desk.key) desk.tiles.openBehind({ kind: 'browser' });
    else desk.drive(owner);
  });
}

/**
 * A seção Agentes, em quadros flutuantes: a barra lateral, que pode ser recolhida, e as janelas, em
 * colunas lado a lado. A barra mostra só o contexto escolhido na faixa da barra de título (a pasta
 * pessoal ou um projeto): começar um chat ali, o que anda nele e os chats dele. Cada contexto tem a
 * sua mesa de janelas: trocar de contexto esconde a do outro (que continua como estava) e mostra a
 * deste. Começa numa janela só, nas boas-vindas; abrir pela barra nunca tira o que está aberto: abre
 * uma janela ao lado, se couber, ou uma aba na janela em uso. Segurar o cabeçalho de uma janela (ou
 * uma aba) e soltar sobre outra a leva para o lado que acender, ou, no centro, a junta às abas dela.
 * O navegador embutido abre numa janela à parte, pela barra de atividades ou sozinho, quando um
 * agente do contexto começa a mexer nele. No modo foco, uma janela só ocupa a área: abrir algo vira
 * aba dela, a faixa de abas dela mostra as de todas, e nada se divide nem se arrasta.
 */
export function PanelComponent({
  collapsed,
  place,
  desk,
  onConnect,
  random,
  chats,
  arrived = false,
}: PanelProps): ReactElement {
  const text = useText();
  const projects = useWording();
  const revision = useRevision();
  const connections = useConnections().state;
  const providers = providersOf(connections);
  const { tiles } = desk;
  const contexts = tiles.tabs.map((tab) => tab.context);
  const drafted = useCrew(draftPlace(contexts, 'new-agent'), revision);
  const planned = useCrew(draftPlace(contexts, 'new-room'), revision);
  const dragging = useMoves(
    (source, target, drop) =>
      source.kind === 'window'
        ? tiles.move(source.id, target, drop)
        : tiles.moveTab(source.id, target, drop),
    tiles.accepts,
  );
  const shared: Shared = {
    chats,
    connected: connections.status !== 'ready' || providers.length > 0,
    connections,
    editor: useDraft(drafted.agents, random, providers),
    onConnect,
    plan: usePlan(planned.rooms),
    revision,
  };
  const chatTiles = useChatTiles(tiles);
  useFollow(desk);
  return (
    <>
      <Sidebar
        collapsed={collapsed || (!desk.focused && tiles.maximized !== undefined)}
        label={text.conversations}
      >
        <PlaceComponent loading={chats?.loading} place={place}>
          {(group) => (
            <GroupComponent
              chats={chats}
              chatTiles={chatTiles}
              group={group}
              onNewFolder={() =>
                group.root === undefined
                  ? place.open(projects.newContext)
                  : place.attach(projects.newFolder)
              }
              revision={revision}
            />
          )}
        </PlaceComponent>
      </Sidebar>
      {desk.parked.map((parked) => (
        <ParkedComponent
          desk={desk}
          dragging={contexts.length > 1 && !desk.focused ? dragging : undefined}
          key={parked.key}
          parked={parked}
          present={parked.key === desk.key}
          shared={shared}
          still={arrived && place.loading}
        />
      ))}
    </>
  );
}
