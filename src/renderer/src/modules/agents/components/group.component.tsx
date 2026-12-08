import type { ReactElement, ReactNode } from 'react';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { LaneComponent } from '../../commands/components/lane.component';
import type { PlaceGroup } from '../../projects/hooks/use-place.hook';
import { QueueComponent } from '../../projects/components/queue.component';
import { SandboxesComponent } from '../../projects/components/sandboxes.component';
import type { Revision } from '../../projects/hooks/use-revision.hook';
import type { ChatsSlot, useChatTiles } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';
import type { Tiles } from '../hooks/use-tiles.hook';
import { ActionsComponent } from './actions.component';

export interface GroupProps {
  readonly group: PlaceGroup;
  readonly tiles: Tiles;
  readonly chats: ChatsSlot | undefined;
  readonly chatTiles: ReturnType<typeof useChatTiles>;
  readonly revision: Revision;
}

/** As pastas cujos chats são do grupo: a raiz e as dos sandboxes dela (pessoal, os sem projeto). */
function foldersOf({ root, sandboxes }: PlaceGroup): (string | undefined)[] {
  return [root, ...sandboxes.map((sandbox) => sandbox.path)];
}

/**
 * O lugar escolhido na barra lateral (o nome dele fica no seletor da barra de título, e as janelas
 * dele, na barra de atividades): no topo, começar um chat ali; embaixo, num projeto, a fila de
 * testes, a de comandos e os sandboxes (cada um enquanto algo anda) e os chats. Agentes, salas e
 * sandboxes se criam na galeria do lugar.
 */
export function GroupComponent(props: GroupProps): ReactElement {
  const { group, chats, chatTiles } = props;
  const { root } = group;
  const crew = useCrew(root, props.revision);
  const folders = foldersOf(group);
  const faceOf = (id: string): ReactNode =>
    chats?.renderFace?.(id, { agents: crew.agents, rooms: crew.rooms });
  return (
    <>
      {chats && <ActionsComponent onNewChat={() => chatTiles.open(undefined, root)} />}
      <NavSection level="block">
        {root !== undefined && (
          <>
            <QueueComponent
              faceOf={faceOf}
              onOpen={() => props.tiles.open({ kind: 'tests', slug: root })}
              project={root}
              titleOf={chats?.titleOf}
            />
            <LaneComponent
              onOpen={() => props.tiles.open({ kind: 'commands', slug: root })}
              project={root}
            />
            <SandboxesComponent
              faceOf={faceOf}
              onBrowse={() => props.tiles.open({ kind: 'browser' })}
              onOpen={(id) =>
                props.tiles.open(
                  id === undefined
                    ? { kind: 'gallery', project: root }
                    : { kind: 'sandbox', slug: id },
                )
              }
              project={root}
            />
          </>
        )}
        {chats?.renderSection({
          folders,
          opened: chatTiles.openedIn(folders),
          open: (id) => chatTiles.open(id, root),
          crew: {
            agents: crew.agents,
            rooms: crew.rooms,
            loading:
              crew.library.state.status === 'loading' ||
              crew.roomsLibrary.state.status === 'loading',
          },
        })}
      </NavSection>
    </>
  );
}
