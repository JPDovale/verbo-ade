import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import type { SandboxStatus } from '../../../../../shared/schemas/sandbox.schema';
import { useHealthWording } from '../hooks/use-health-wording.hook';
import { useWording } from '../hooks/use-wording.hook';

/** A cor do ponto de cada estado: no ar, caído, ou no meio do caminho (na fila também; parado, apagado). */
const TONES: Readonly<Record<SandboxStatus, 'positive' | 'danger' | 'pending' | 'idle'>> = {
  stopped: 'idle',
  queued: 'pending',
  preparing: 'pending',
  starting: 'pending',
  running: 'positive',
  stopping: 'pending',
  failed: 'danger',
};

/**
 * O ponto de estado de um sandbox, com o nome do estado para quem não vê a cor. No ar com uma porta
 * conferida sem responder (`health`), ele volta a pulsar: a aplicação ainda não está toda de pé.
 */
export function StatusComponent({
  status,
  health,
}: {
  readonly status: SandboxStatus;
  /** Se cada porta conferida responde agora, pela variável. */
  readonly health?: Readonly<Record<string, boolean>> | undefined;
}): ReactElement {
  const wording = useWording();
  const said = useHealthWording();
  const silent = Object.values(health ?? {}).includes(false);
  if (status === 'running' && silent) return <Dot label={said.unhealthy} tone="pending" />;
  return <Dot label={wording.status(status)} tone={TONES[status]} />;
}
