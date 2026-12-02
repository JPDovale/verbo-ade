import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import type { SandboxStatus } from '../../../../../shared/schemas/sandbox.schema';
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

/** O ponto de estado de um sandbox, com o nome do estado para quem não vê a cor. */
export function StatusComponent({ status }: { readonly status: SandboxStatus }): ReactElement {
  const wording = useWording();
  return <Dot label={wording.status(status)} tone={TONES[status]} />;
}
