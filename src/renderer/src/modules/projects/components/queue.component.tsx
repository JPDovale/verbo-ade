import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useQueue } from '../hooks/use-queue.hook';
import { useWording } from '../hooks/use-wording.hook';
import { VerdictComponent } from './verdict.component';

export interface QueueProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Abre os testes do projeto. */
  readonly onOpen: () => void;
  /** O título do chat que pediu, quando se sabe. */
  readonly titleOf?: ((chat: string) => string | undefined) | undefined;
}

/** Quem pediu a execução: o agente, o título do chat, o id dele ou a pessoa. */
function whoOf(run: TestRun, you: string, titleOf: QueueProps['titleOf']): string {
  if (run.requester === null) return you;
  return run.agent ?? titleOf?.(run.requester) ?? run.requester;
}

/**
 * A fila de testes de um projeto numa linha da barra lateral, embaixo do nome dele, só enquanto algo
 * anda: quantas rodam, quantas esperam, as baterias que faltam e as falhas, ao vivo. Passar o mouse
 * mostra cada execução (quem pediu, o estado e quantas baterias já foram); pressionar abre os
 * testes do projeto.
 */
export function QueueComponent({ project, onOpen, titleOf }: QueueProps): ReactElement | null {
  const wording = useWording();
  const queue = useQueue(project);
  if (queue === undefined) return null;
  const runs = [...queue.running, ...queue.queued];
  if (runs.length === 0) return null;
  const line = wording.queueLine(queue);
  return (
    <HoverCard
      content={
        <Stack align="stretch" gap="tiny">
          {runs.map((run) => (
            <Stack align="center" direction="row" gap="small" key={run.id}>
              <VerdictComponent label={wording.runStatus(run.status)} status={run.status} />
              <Text inline size="small">
                {wording.queueRun(whoOf(run, wording.you, titleOf), run)}
              </Text>
            </Stack>
          ))}
        </Stack>
      }
      layout="row"
      width="wide"
    >
      <NavItem
        active={false}
        label={line}
        leading={<Dot label={wording.tests} tone={queue.running.length > 0 ? 'pending' : 'idle'} />}
        onPress={onOpen}
      />
    </HoverCard>
  );
}
