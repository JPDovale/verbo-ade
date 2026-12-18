import type { ReactElement, ReactNode } from 'react';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { LaneComponent } from '../../commands/components/lane.component';
import { QueueComponent } from '../../projects/components/queue.component';
import { SandboxesComponent } from '../../projects/components/sandboxes.component';
import type { PlaceGroup } from '../../projects/hooks/use-place.hook';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import type { ChatsSlot } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';
import { useWording } from '../hooks/use-wording.hook';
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
 * O que anda no projeto escolhido, uma seção dos detalhes da máquina em foco (na barra de status):
 * o título e, empilhados, a fila de testes, a de comandos e os sandboxes no ar, cada um abrindo a
 * janela dele. Na pasta pessoal, nada.
 */
export function RunningComponent({ group, chats, onOpen }: RunningProps): ReactElement | null {
  const { root } = group;
  const wording = useWording();
  const crew = useCrew(root, useRevision());
  if (root === undefined) return null;
  const faceOf = (id: string): ReactNode =>
    chats?.renderFace?.(id, { agents: crew.agents, rooms: crew.rooms });
  return (
    <Stack align="start" gap="tiny">
      <Text inline size="small" tone="muted">
        {wording.inThisProject}
      </Text>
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
    </Stack>
  );
}
