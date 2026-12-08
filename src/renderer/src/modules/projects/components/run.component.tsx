import { useState, type ReactElement, type ReactNode } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { ValueLink } from '../../../design-system/primitives/value-link.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useTestLog } from '../hooks/use-test-log.hook';
import { useWording } from '../hooks/use-wording.hook';
import { VerdictComponent } from './verdict.component';

export function isLive(run: TestRun): boolean {
  return run.status === 'queued' || run.status === 'running';
}

/** A saída da execução, relida enquanto ela anda. */
function Log({ run }: { readonly run: TestRun }): ReactElement {
  const wording = useWording();
  const log = useTestLog(run.id);
  return <Output text={log === '' ? wording.noOutput : log} />;
}

/** A cor do ponto de como uma bateria terminou. */
const TONES = {
  passed: 'positive',
  failed: 'danger',
  timeout: 'danger',
  skipped: 'idle',
} as const;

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

/** As baterias de uma execução, cada uma abrindo a saída na parte dela. */
export function Suites({
  run,
  onOutput,
}: {
  readonly run: TestRun;
  readonly onOutput: (suite: string) => void;
}): ReactElement {
  return (
    <Stack align="stretch" gap="none">
      {run.suites.map((suite) => (
        <Suite key={suite} onOutput={onOutput} run={run} suite={suite} />
      ))}
    </Stack>
  );
}

/** O que se vê de uma execução aberta: as baterias, o erro, cancelar e, na larga, a pasta e a saída. */
function Details({
  run,
  onCancel,
  narrow,
  onOutput,
}: {
  readonly run: TestRun;
  readonly onCancel: () => void;
  readonly narrow: boolean;
  readonly onOutput: ((suite: string) => void) | undefined;
}): ReactElement {
  const wording = useWording();
  const asker = run.requester === null ? wording.byYou : wording.askedBy(run.agent, run.requester);
  return (
    <Stack align="stretch" gap="small">
      {/* Na estreita, quem pediu já é o rosto na linha. */}
      {!narrow && (
        <Text size="small" tone="faint">
          {`${asker} · ${run.source}`}
        </Text>
      )}
      {onOutput ? (
        <Suites onOutput={onOutput} run={run} />
      ) : (
        run.results.map((result) => (
          <Text
            key={result.suite}
            size="small"
            tone={result.status === 'passed' ? 'muted' : 'danger'}
          >
            {wording.suiteLine(result)}
          </Text>
        ))
      )}
      {run.error !== null && (
        <Text size="small" tone="danger">
          {run.error}
        </Text>
      )}
      {isLive(run) && (
        <Stack align="start">
          <Button icon="stop" onPress={onCancel} variant="quiet">
            {wording.cancelRun}
          </Button>
        </Stack>
      )}
      {!narrow && <Log run={run} />}
    </Stack>
  );
}

/**
 * O resumo de uma execução numa linha, cortado onde a linha acaba. Na estreita: o ponto, o rosto e o
 * nome de quem pediu, o estado depois de um traço e quantos itens rodam.
 */
function Summary({
  run,
  narrow,
  avatar,
  asker,
}: {
  readonly run: TestRun;
  readonly narrow: boolean;
  readonly avatar: ReactNode;
  readonly asker: string | undefined;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack direction="row" gap="small" align="center" fill>
      <VerdictComponent label={wording.runStatus(run.status)} status={run.status} />
      {avatar}
      {/* Numa pilha só dele, o texto não encolhe: quem é cortado é o que vem depois. */}
      <Stack direction="row" gap="tiny">
        {narrow && asker !== undefined && (
          <>
            <Text inline size="small">
              {asker}
            </Text>
            <Text inline size="small" tone="faint">
              –
            </Text>
          </>
        )}
        <Text inline size="small">
          {narrow ? wording.runState(run) : run.id}
        </Text>
      </Stack>
      <Text inline size="small" tone="faint">
        {narrow ? wording.suiteCount(run.suites.length) : wording.runLine(run)}
      </Text>
      {!narrow && run.agent !== undefined && (
        <Text inline size="small" tone="muted">
          {run.agent}
        </Text>
      )}
    </Stack>
  );
}

/**
 * Uma execução de testes, numa linha que se abre: o estado, a branch, a fila ou a vaga; aberta, o
 * resultado de cada bateria, quem pediu, cancelar (enquanto anda) e a saída. Numa coluna estreita
 * (`narrow`, a seção lateral de um chat), a linha diz quem pediu (o rosto e o nome), o estado e quantos itens,
 * com o botão da saída inteira; aberta, só os itens, cada um abrindo a saída na parte dele.
 */
export function RunComponent({
  run,
  onCancel,
  narrow = false,
  onOutput,
  avatar,
  asker,
}: {
  readonly run: TestRun;
  readonly onCancel: () => void;
  readonly narrow?: boolean;
  /** Abre a saída num terminal (a inteira, ou na parte de uma bateria). */
  readonly onOutput?: ((suite?: string) => void) | undefined;
  /** O rosto e o nome do chat que pediu a execução. */
  readonly avatar?: ReactNode;
  readonly asker?: string | undefined;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      action={
        onOutput && (
          <IconButton
            icon="logs"
            label={wording.openOutput}
            onPress={() => onOutput()}
            shape="tiny"
            tone="raised"
          />
        )
      }
      label={
        narrow
          ? `${asker === undefined ? '' : `${asker} – `}${wording.runState(run)}: ${run.suites.join(', ')}`
          : `${run.id}: ${wording.runStatus(run.status)}`
      }
      onToggle={() => setOpen((current) => !current)}
      open={open}
      summary={<Summary asker={asker} avatar={avatar} narrow={narrow} run={run} />}
    >
      {open && <Details narrow={narrow} onCancel={onCancel} onOutput={onOutput} run={run} />}
    </Disclosure>
  );
}
