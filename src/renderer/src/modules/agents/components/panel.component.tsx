import { Fragment, type ReactElement } from 'react';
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
import { useMoves } from '../hooks/use-moves.hook';
import type { Context, Tiles } from '../hooks/use-tiles.hook';
import { ActionsComponent } from './actions.component';
import { GroupComponent } from './group.component';
import { PaneComponent } from './pane.component';

/** Os provedores com conta conectada (nenhum enquanto as contas não chegaram). */
function providersOf(state: ReturnType<typeof useConnections>['state']): Provider[] {
  return state.status === 'ready' ? state.connections.map((connection) => connection.provider) : [];
}

/** A escala dos tamanhos: as frações viram pesos de 1 a 48. */
const SCALE = 48;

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

/**
 * A chave de uma janela: muda quando ela passa a ser de outro projeto, para não mostrar, enquanto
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
 * salas. Cada janela é do lugar de onde foi aberta. Começa numa janela
 * só, nas boas-vindas; abrir pela barra troca o que uma janela mostra (ou abre outra ao lado), e
 * segurar o cabeçalho de uma janela e soltar sobre outra a leva para o lado que acender. O navegador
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
  const contexts = tiles.columns.flat().map((tile) => tile.context);
  const drafted = useCrew(draftPlace(contexts, 'new-agent'), revision);
  const planned = useCrew(draftPlace(contexts, 'new-room'), revision);
  const editor = useDraft(drafted.agents, random, providers);
  const plan = usePlan(planned.rooms);
  const movesOf = useMoves(tiles.move);
  const connected = connections.status !== 'ready' || providers.length > 0;
  const many = contexts.length > 1;
  const chatTiles = useChatTiles(tiles, many ? movesOf : undefined);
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
      <TilesView tiles={tiles}>
        {(tile) => {
          const shown = chatTiles.tileOf(tile);
          return (
            <PaneComponent
              chat={shown && chats ? { slot: chats, tile: shown } : undefined}
              chats={chats}
              connected={connected}
              connections={connections}
              editor={editor}
              key={keyOf(tile.id, tile.context)}
              moves={many ? movesOf(tile.id) : undefined}
              onConnect={onConnect}
              plan={plan}
              revision={revision}
              tile={tile}
              tiles={tiles}
            />
          );
        }}
      </TilesView>
    </>
  );
}
