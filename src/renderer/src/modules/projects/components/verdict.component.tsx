import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';

/** A cor do ponto de cada estado de uma execução. */
const TONES: Readonly<Record<TestRun['status'], 'positive' | 'danger' | 'pending' | 'idle'>> = {
  queued: 'pending',
  running: 'pending',
  passed: 'positive',
  failed: 'danger',
  cancelled: 'idle',
  error: 'danger',
};

/** O ponto de como uma execução de testes está, com o que ele diz para quem não vê a cor. */
export function VerdictComponent({
  status,
  label,
}: {
  readonly status: TestRun['status'];
  readonly label: string;
}): ReactElement {
  return <Dot label={label} tone={TONES[status]} />;
}
