import type { ReactElement, ReactNode } from 'react';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { LaneComponent } from '../../commands/components/lane.component';
import { QueueComponent } from '../../projects/components/queue.component';
import { SandboxesComponent } from '../../projects/components/sandboxes.component';
import type { PlaceGroup } from '../../projects/hooks/use-place.hook';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import type { ChatsSlot } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';
import type { Context } from '../hooks/use-tiles.hook';

export interface RunningProps {
  /** O lugar escolhido na faixa de contextos da barra de título. */
  readonly group: PlaceGroup;
  /** Os chats: o rosto de quem pediu cada coisa e o título da conversa. */
  readonly chats: ChatsSlot | undefined;
  /** Abre (ou mostra) a janela do que foi pressionado. */
  readonly onOpen: (context: Context) => void;
}

/**
 * O que anda no projeto escolhido, no canto esquerdo da barra de status: a fila de testes, a de
 * comandos e os sandboxes no ar, cada um só enquanto algo anda. Na pasta pessoal, nada. Juntos,
 * eles cedem o espaço ao resto da barra (cortando os nomes e, sem os nomes, pelo fim do grupo).
 */
export function RunningComponent({ group, chats, onOpen }: RunningProps): ReactElement | null {
  const { root } = group;
  const crew = useCrew(root, useRevision());
  if (root === undefined) return null;
  const faceOf = (id: string): ReactNode =>
    chats?.renderFace?.(id, { agents: crew.agents, rooms: crew.rooms });
  return (
    <Strip variant="status">
      <QueueComponent
        faceOf={faceOf}
        onOpen={() => onOpen({ kind: 'tests', slug: root })}
        project={root}
        titleOf={chats?.titleOf}
      />
      <LaneComponent onOpen={() => onOpen({ kind: 'commands', slug: root })} project={root} />
      <SandboxesComponent
        faceOf={faceOf}
        onBrowse={() => onOpen({ kind: 'browser' })}
        onOpen={(id) =>
          onOpen(
            id === undefined ? { kind: 'gallery', project: root } : { kind: 'sandbox', slug: id },
          )
        }
        project={root}
      />
    </Strip>
  );
}
