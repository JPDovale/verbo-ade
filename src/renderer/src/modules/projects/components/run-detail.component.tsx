import { useState, type ReactElement, type ReactNode } from 'react';
import type { ChartTone } from '../../../design-system/primitives/proportion.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Proportion } from '../../../design-system/primitives/proportion.primitive';
import { Screen } from '../../../design-system/primitives/screen.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { OutputComponent } from '../../terminal/components/output.component';
import { useWording } from '../hooks/use-wording.hook';
import { SuitesComponent } from './suites.component';
import { VerdictComponent } from './verdict.component';

/** A execução ainda anda: esperando na fila ou rodando. */
function isLive(run: TestRun): boolean {
  return run.status === 'queued' || run.status === 'running';
}

/** As baterias que falharam (ou passaram do limite) numa execução. */
function failedOf(run: TestRun): string[] {
  return run.results
    .filter((result) => result.status === 'failed' || result.status === 'timeout')
    .map((result) => result.suite);
}

/** A cor de cada bateria na barra do tempo: a da que roda é a de destaque; a que não veio, apagada. */
function toneOf(run: TestRun, suite: string): ChartTone {
  const result = run.results.find((one) => one.suite === suite);
  if (result === undefined) return run.status === 'running' ? 'accent' : 'track';
  if (result.status === 'passed') return 'positive';
  return result.status === 'skipped' ? 'track' : 'danger';
}

/** A barra do tempo: cada bateria do tamanho do que levou (as que não levaram nada, um mínimo igual). */
function partsOf(run: TestRun): { readonly value: number; readonly tone: ChartTone }[] {
  const seconds = run.results.map((result) => result.seconds);
  const least = Math.max(1, Math.max(0, ...seconds) / 20);
  return run.suites.map((suite) => ({
    value: Math.max(least, run.results.find((one) => one.suite === suite)?.seconds ?? 0),
    tone: toneOf(run, suite),
  }));
}

export interface RunDetailProps {
  readonly run: TestRun;
  /** O rosto de quem pediu. */
  readonly face: ReactNode;
  /** O nome de quem pediu. */
  readonly name: string;
  /** De onde é o código que rodou (o projeto, um sandbox). */
  readonly place: string;
  readonly onCancel: () => void;
  /** Pede de novo, do código de onde esta veio, só as baterias dadas. */
  readonly onRun: (suites: readonly string[]) => void;
}

/** As ações de uma execução: cancelar, enquanto anda; rodar de novo (ou só as que falharam), depois. */
function Actions({
  run,
  onCancel,
  onRun,
}: Pick<RunDetailProps, 'run' | 'onCancel' | 'onRun'>): ReactElement {
  const wording = useWording();
  const failed = failedOf(run);
  if (isLive(run))
    return (
      <Button icon="stop" onPress={onCancel} variant="quiet">
        {wording.cancelRun}
      </Button>
    );
  return (
    <>
      {failed.length > 0 && (
        <Button onPress={() => onRun(failed)}>{wording.board.rerunFailed}</Button>
      )}
      <Button icon="test" onPress={() => onRun(run.suites)}>
        {wording.board.rerun}
      </Button>
    </>
  );
}

/** A saída da execução numa tela: a de uma bateria (a escolhida) ou a inteira. */
function Output({
  run,
  suite,
  onWhole,
}: {
  readonly run: TestRun;
  readonly suite: string | undefined;
  readonly onWhole: () => void;
}): ReactElement {
  const { board } = useWording();
  const shown = suite ?? board.whole;
  return (
    <Screen
      grow
      bar={
        <>
          <Text inline size="small" tone="muted">
            {board.outputOf}
          </Text>
          <Text inline size="small">
            {shown}
          </Text>
          <Spacer />
          {suite !== undefined && (
            <Button onPress={onWhole} variant="quiet">
              {board.whole}
            </Button>
          )}
        </>
      }
    >
      <OutputComponent
        key={`${run.id} ${suite ?? ''}`}
        label={`${board.outputOf} ${shown}`}
        // As baterias se anunciam assim na saída.
        mark={suite === undefined ? undefined : `▸ ${suite}: `}
        source={{ run: run.id }}
      />
    </Screen>
  );
}

/** Quanto a execução levou, quando já terminou. */
function tookOf(run: TestRun, elapsed: (seconds: number) => string): string | undefined {
  if (run.started === null || run.finished === null) return undefined;
  return elapsed((Date.parse(run.finished) - Date.parse(run.started)) / 1000);
}

/**
 * Uma execução de testes por inteiro: o estado, quem pediu e as ações (cancelar enquanto anda; rodar
 * de novo, ou só as que falharam, depois); de onde veio o código e quanto levou; a barra do tempo de
 * cada bateria; as baterias, cada uma abrindo a saída na parte dela; e a saída, numa tela embaixo que
 * cresce até o fim da janela. Abre na primeira bateria que falhou.
 */
export function RunDetailComponent({
  run,
  face,
  name,
  place,
  onCancel,
  onRun,
}: RunDetailProps): ReactElement {
  const wording = useWording();
  const { elapsed } = useFormats();
  const [suite, setSuite] = useState<string | undefined>(failedOf(run)[0]);
  const took = tookOf(run, elapsed);
  const facts = [wording.codeLine(run), place, took === undefined ? '' : wording.board.took(took)];
  return (
    <Stack align="stretch" fill gap="medium">
      <Stack align="center" direction="row" gap="small" wrap>
        <VerdictComponent label={wording.runStatus(run.status)} status={run.status} />
        <Text inline>{wording.runState(run)}</Text>
        {face}
        <Text inline tone="muted" whole>
          {name}
        </Text>
        <Spacer />
        <Actions onCancel={onCancel} onRun={onRun} run={run} />
      </Stack>
      <Text numeric size="small" tone="faint">
        {facts.filter(Boolean).join(' · ')}
      </Text>
      <Proportion label={wording.board.timeline} parts={partsOf(run)} size="bar" />
      {run.error !== null && (
        <Text size="small" tone="danger">
          {run.error}
        </Text>
      )}
      <SuitesComponent onOutput={setSuite} run={run} />
      <Output onWhole={() => setSuite(undefined)} run={run} suite={suite} />
    </Stack>
  );
}
