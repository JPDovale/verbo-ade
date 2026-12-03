import { Fragment, useState, type ReactElement, type ReactNode } from 'react';
import type { Provider } from '../../../../../shared/schemas/connection.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { Area } from '../../../design-system/primitives/area.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Splitter } from '../../../design-system/primitives/splitter.primitive';
import { useDriven } from '../../browser/hooks/use-driven.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { PlaceComponent } from '../../projects/components/place.component';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import { useChatTiles, type ChatsSlot } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';
import type { Desk } from '../hooks/use-desk.hook';
import { useDraft } from '../hooks/use-draft.hook';
import type { Label } from '../hooks/use-label.hook';
import { useMoves, type Dragging, type Moves } from '../hooks/use-moves.hook';
import type { Context, Tab, Tile, Tiles } from '../hooks/use-tiles.hook';
import { ActionsComponent } from './actions.component';
import { GroupComponent } from './group.component';
import { PaneComponent } from './pane.component';
import { TabsComponent } from './tabs.component';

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

/** O nome e o ícone guardados de cada aba, que só mudam quando a aba conta outros. */
function useLabels(): {
  readonly labels: Readonly<Record<string, Label>>;
  readonly tell: (tab: string, label: Label) => void;
} {
  const [labels, setLabels] = useState<Readonly<Record<string, Label>>>({});
  return {
    labels,
    tell: (tab, label) =>
      setLabels((current) => {
        const known = current[tab];
        if (known?.label === label.label && known.icon === label.icon) return current;
        return { ...current, [tab]: label };
      }),
  };
}

/**
 * As janelas em colunas: cada coluna e cada janela do tamanho que lhe cabe, e entre elas as divisas
 * que, arrastadas, trocam o espaço entre as vizinhas. Cada janela tem todas as suas abas montadas, só
 * a da vez à mostra (as outras guardam o que tinham), e a faixa delas, mesmo com uma só; com uma
 * janela maximizada, as outras também ficam montadas, escondidas. A largura do palco vai para as
 * janelas decidirem se cabe mais uma.
 */
function TilesView({
  tiles,
  dragging,
  markOf,
  children,
}: {
  readonly tiles: Tiles;
  /** Arrastar janelas e abas (sem ele, com uma aba só, nada se arrasta). */
  readonly dragging: Dragging | undefined;
  /** O sinal do estado do que cada aba mostra, na faixa das abas. */
  readonly markOf: (context: Context) => ReactNode;
  readonly children: (tab: Tab, tile: Tile, framing: Framing) => ReactElement;
}): ReactElement {
  const text = useText();
  const { labels, tell } = useLabels();
  const { maximized } = tiles;
  const split = maximized === undefined;
  // Toda janela tem a faixa das abas, mesmo com uma só: o que ela mostra tem o mesmo ícone e nome.
  const movesOf = (tile: Tile): Moves => ({
    ...dragging?.window(tile.id),
    tabs: (
      <TabsComponent
        dragging={dragging}
        labels={labels}
        markOf={markOf}
        tile={tile}
        tiles={tiles}
      />
    ),
    onFocus: () => tiles.focus(tile.id),
  });
  return (
    <Area direction="row" onWidth={tiles.measure} weight={SCALE}>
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
            hidden={!split && !column.some((tile) => tile.id === maximized)}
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
                  hidden={!split && tile.id !== maximized}
                  weight={SCALE * tiles.heightOf(tile.id)}
                >
                  {tile.tabs.map((tab) => (
                    <Area hidden={tab.id !== tile.active} key={tab.id} weight={SCALE}>
                      {children(tab, tile, {
                        moves: movesOf(tile),
                        onLabel: (label) => tell(tab.id, label),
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

/** Se a janela mostra algo do projeto fechado: as pastas dele, a raiz ou um sandbox dele. */
function belongsTo(root: string, sandboxes: readonly Sandbox[]): (context: Context) => boolean {
  const folders = new Set([root, ...sandboxes.map((sandbox) => sandbox.path)]);
  const slugs = new Set([root, ...sandboxes.map((sandbox) => sandbox.id)]);
  return (context) => {
    if ('project' in context) return context.project !== undefined && folders.has(context.project);
    return 'slug' in context && slugs.has(context.slug);
  };
}

/** O que a seção recebe do app. */
export interface PanelProps {
  readonly collapsed: boolean;
  /** As janelas (de quem monta a seção). */
  readonly desk: Desk;
  /** Leva às conexões das configurações (criar um agente pede um provedor conectado). */
  readonly onConnect: () => void;
  readonly random?: (() => number) | undefined;
  /** Os chats, na barra e nas janelas (sem eles, só agentes e salas). */
  readonly chats?: ChatsSlot | undefined;
}

/**
 * A seção Agentes, em quadros flutuantes: a barra lateral, que pode ser recolhida, e as janelas, em
 * colunas lado a lado. No topo da barra, abrir um projeto; embaixo, os espaços: a
 * pasta pessoal e cada projeto aberto, com os chats dele e, no cabeçalho, a galeria dos agentes e
 * salas. Cada aba é do lugar de onde foi aberta. Começa numa janela só, nas boas-vindas; abrir pela
 * barra nunca tira o que está aberto: abre uma janela ao lado, se couber, ou uma aba na janela em uso.
 * Segurar o cabeçalho de uma janela (ou uma aba) e soltar sobre outra a leva para o lado que acender,
 * ou, no centro, a junta às abas dela. O navegador
 * embutido abre numa janela à parte, pela barra de atividades ou sozinho, quando um agente começa a
 * mexer nele.
 */
export function PanelComponent({
  collapsed,
  desk,
  onConnect,
  random,
  chats,
}: PanelProps): ReactElement {
  const text = useText();
  const revision = useRevision();
  const connections = useConnections().state;
  const providers = providersOf(connections);
  const { tiles } = desk;
  const contexts = tiles.tabs.map((tab) => tab.context);
  const drafted = useCrew(draftPlace(contexts, 'new-agent'), revision);
  const planned = useCrew(draftPlace(contexts, 'new-room'), revision);
  const editor = useDraft(drafted.agents, random, providers);
  const plan = usePlan(planned.rooms);
  const dragging = useMoves(
    (source, target, drop) =>
      source.kind === 'window'
        ? tiles.move(source.id, target, drop)
        : tiles.moveTab(source.id, target, drop),
    tiles.accepts,
  );
  const connected = connections.status !== 'ready' || providers.length > 0;
  const many = contexts.length > 1;
  const chatTiles = useChatTiles(tiles);
  // Um agente começou a mexer no navegador: a janela dele abre, para a pessoa acompanhar.
  useDriven(() => tiles.open({ kind: 'browser' }));
  return (
    <>
      <Sidebar collapsed={collapsed || tiles.maximized !== undefined} label={text.agents}>
        <PlaceComponent
          loading={chats?.loading}
          renderTop={(openProject) => <ActionsComponent onNewProject={openProject} />}
          onClose={(root, sandboxes) => tiles.discard(belongsTo(root, sandboxes))}
          onSettings={(root) => tiles.open({ kind: 'mine', slug: root })}
        >
          {(group) => (
            <GroupComponent
              chats={chats}
              chatTiles={chatTiles}
              group={group}
              revision={revision}
              tiles={tiles}
            />
          )}
        </PlaceComponent>
      </Sidebar>
      <TilesView
        dragging={many ? dragging : undefined}
        markOf={(context) => context.kind === 'chat' && chats?.renderMark?.(context.slug)}
        tiles={tiles}
      >
        {(tab, tile, { moves, onLabel }) => {
          const shown = chatTiles.tileOf(tab, tile.id, moves);
          return (
            <PaneComponent
              chat={shown && chats ? { slot: chats, tile: shown } : undefined}
              chats={chats}
              connected={connected}
              connections={connections}
              editor={editor}
              frame={tile.id}
              key={keyOf(tab.id, tab.context)}
              moves={moves}
              onConnect={onConnect}
              onLabel={onLabel}
              plan={plan}
              revision={revision}
              tab={tab}
              tiles={tiles}
            />
          );
        }}
      </TilesView>
    </>
  );
}
