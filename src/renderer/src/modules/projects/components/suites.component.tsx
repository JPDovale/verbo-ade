import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { ValueLink } from '../../../design-system/primitives/value-link.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useWording } from '../hooks/use-wording.hook';

/** A cor do ponto de como uma bateria terminou. */
const TONES = {
  passed: 'positive',
  failed: 'danger',
  timeout: 'danger',
  skipped: 'idle',
} as const;

/** A execução ainda anda: esperando na fila ou rodando. */
function isLive(run: TestRun): boolean {
  return run.status === 'queued' || run.status === 'running';
}

/** Uma bateria numa linha: o ponto de como está, o nome e quanto levou; abre a saída na parte dela. */
function Suite({
  run,
  suite,
  onOutput,
}: {
  readonly run: TestRun;
  readonly suite: string;
  readonly onOutput: (suite: string) => void;
}): ReactElement {
  const wording = useWording();
  const result = run.results.find((one) => one.suite === suite);
  // Sem resultado: esperando a vez enquanto a execução anda; terminada, nem rodou.
  const without = isLive(run) ? wording.waiting : '—';
  const state = result ? wording.suiteStatus(result.status) : without;
  const pending = isLive(run) ? 'pending' : 'idle';
  return (
    <ValueLink
      label={wording.openSuite(suite, state)}
      mark={<Dot label={state} tone={result ? TONES[result.status] : pending} />}
      name={suite}
      onPress={() => onOutput(suite)}
      value={result ? wording.took(result) : ''}
    />
  );
}

export interface SuitesProps {
  readonly run: TestRun;
  /** Abre a saída na parte de uma bateria. */
  readonly onOutput: (suite: string) => void;
}

/** As baterias de uma execução, uma por linha, cada uma abrindo a saída na parte dela. */
export function SuitesComponent({ run, onOutput }: SuitesProps): ReactElement {
  return (
    <Stack align="stretch" gap="none">
      {run.suites.map((suite) => (
        <Suite key={suite} onOutput={onOutput} run={run} suite={suite} />
      ))}
    </Stack>
  );
}
