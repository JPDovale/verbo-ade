import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useTestLog } from '../hooks/use-test-log.hook';
import { useWording } from '../hooks/use-wording.hook';

/** A cor do ponto de cada estado de uma execução. */
const TONES: Readonly<Record<TestRun['status'], 'positive' | 'danger' | 'pending' | 'idle'>> = {
  queued: 'pending',
  running: 'pending',
  passed: 'positive',
  failed: 'danger',
  cancelled: 'idle',
  error: 'danger',
};

/** O que se vê de uma execução aberta: as baterias, o erro, cancelar e a saída. */
function Details({
  run,
  onCancel,
}: {
  readonly run: TestRun;
  readonly onCancel: () => void;
}): ReactElement {
  const wording = useWording();
  const live = run.status === 'queued' || run.status === 'running';
  const log = useTestLog(run.id, live);
  return (
    <Stack align="stretch" gap="small">
      <Text size="small" tone="faint">
        {`${run.requester === null ? wording.byYou : wording.askedBy(run.agent, run.requester)} · ${run.source}`}
      </Text>
      {run.results.map((result) => (
        <Text
          key={result.suite}
          size="small"
          tone={result.status === 'passed' ? 'muted' : 'danger'}
        >
          {wording.suiteLine(result)}
        </Text>
      ))}
      {run.error !== null && (
        <Text size="small" tone="danger">
          {run.error}
        </Text>
      )}
      {live && (
        <Stack align="start">
          <Button icon="stop" onPress={onCancel} variant="quiet">
            {wording.cancelRun}
          </Button>
        </Stack>
      )}
      <Output text={log === '' ? wording.noOutput : log} />
    </Stack>
  );
}

/**
 * Uma execução de testes, numa linha que se abre: o estado, a branch, a fila ou a vaga; aberta, o
 * resultado de cada bateria, quem pediu, cancelar (enquanto anda) e a saída.
 */
export function RunComponent({
  run,
  onCancel,
}: {
  readonly run: TestRun;
  readonly onCancel: () => void;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      label={`${run.id}: ${wording.runStatus(run.status)}`}
      onToggle={() => setOpen((current) => !current)}
      open={open}
      summary={
        <Stack direction="row" gap="small" align="center">
          <Dot label={wording.runStatus(run.status)} tone={TONES[run.status]} />
          <Text inline size="small">
            {run.id}
          </Text>
          <Text inline size="small" tone="faint">
            {wording.runLine(run)}
          </Text>
          {run.agent !== undefined && (
            <Text inline size="small" tone="muted">
              {run.agent}
            </Text>
          )}
        </Stack>
      }
    >
      {open && <Details onCancel={onCancel} run={run} />}
    </Disclosure>
  );
}
