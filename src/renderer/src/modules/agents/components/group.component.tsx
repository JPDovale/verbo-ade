import type { ReactElement, ReactNode } from 'react';
import {
  NavGroup,
  type NavGroupProps,
} from '../../../design-system/primitives/nav-group.primitive';
import { LaneComponent } from '../../commands/components/lane.component';
import { useWording as useCommandsWording } from '../../commands/hooks/use-wording.hook';
import type { PlaceGroup } from '../../projects/components/place.component';
import { QueueComponent } from '../../projects/components/queue.component';
import { SandboxesComponent } from '../../projects/components/sandboxes.component';
import type { Revision } from '../../projects/hooks/use-revision.hook';
import { useWording } from '../../projects/hooks/use-wording.hook';
import type { ChatsSlot, useChatTiles } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';
import type { Tiles } from '../hooks/use-tiles.hook';
import { useWording as useAgentWording } from '../hooks/use-wording.hook';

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
 * Os botões do cabeçalho: a galeria dos agentes e salas do lugar e, num projeto, os testes, as
 * métricas e a fila de comandos dele.
 */
function buttonsOf(
  { group, tiles }: GroupProps,
  wording: ReturnType<typeof useAgentWording>,
  metrics: ReturnType<typeof useWording>['metrics'],
  commands: ReturnType<typeof useCommandsWording>,
): NavGroupProps['buttons'] {
  const { root, header } = group;
  const gallery = {
    icon: 'gallery',
    label: wording.galleryOf(header.title),
    onPress: () => tiles.open({ kind: 'gallery', project: root }),
  } as const;
  if (root === undefined) return [gallery];
  return [
    {
      icon: 'lab',
      label: wording.testsOf(header.title),
      onPress: () => tiles.open({ kind: 'tests', slug: root }),
    },
    {
      icon: 'metrics',
      label: metrics.of(header.title),
      onPress: () => tiles.open({ kind: 'metrics', slug: root }),
    },
    {
      icon: 'queued',
      label: commands.of(header.title),
      onPress: () => tiles.open({ kind: 'commands', slug: root }),
    },
    gallery,
  ];
}

/**
 * Um grupo da barra lateral: o cabeçalho, com os botões dele e o "+" (que começa um chat ali), e
 * embaixo, num projeto, a fila de testes e os sandboxes (cada um enquanto algo anda) e os chats.
 * Agentes, salas e sandboxes se criam na galeria do lugar.
 */
export function GroupComponent(props: GroupProps): ReactElement {
  const wording = useWording();
  const agentWording = useAgentWording();
  const commandsWording = useCommandsWording();
  const { group, chats, chatTiles } = props;
  const { root, header } = group;
  const crew = useCrew(root, props.revision);
  const folders = foldersOf(group);
  const faceOf = (id: string): ReactNode =>
    chats?.renderFace?.(id, { agents: crew.agents, rooms: crew.rooms });
  return (
    <NavGroup
      {...group.header}
      add={
        chats && {
          label: wording.newChatIn(header.title),
          onPress: () => chatTiles.open(undefined, root),
        }
      }
      buttons={buttonsOf(props, agentWording, wording.metrics, commandsWording)}
    >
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
            crew.library.state.status === 'loading' || crew.roomsLibrary.state.status === 'loading',
        },
      })}
    </NavGroup>
  );
}
