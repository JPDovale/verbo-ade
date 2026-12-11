import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Sheet } from '../../../design-system/primitives/sheet.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useAskerName } from '../hooks/use-asker-name.hook';
import { usePlaces } from '../hooks/use-places.hook';
import { useTests, type Tests } from '../hooks/use-tests.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AskerFaceComponent, type FaceOf } from './asker-face.component';
import { RunDetailComponent } from './run-detail.component';

export interface RunWindowProps {
  /** A raiz do projeto da execução. */
  readonly project: string;
  /** O id da execução. */
  readonly run: string;
  /** Os botões do canto do cabeçalho (maximizar, fechar). */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  /** Os agentes, para o rosto e o nome de quem pediu. */
  readonly agents?: readonly Agent[] | undefined;
  readonly faceOf?: FaceOf | undefined;
}

/**
 * A execução entre as do projeto, relida quando alguma muda. Antiga, fora da primeira leva, pede as
 * outras até achá-la (`hidden` enquanto procura).
 */
function useRun(
  project: string,
  id: string,
): { readonly tests: Tests; readonly run: TestRun | undefined; readonly hidden: boolean } {
  const tests = useTests(project);
  const { state, more } = tests;
  const board = state.status === 'ready' ? state.board : undefined;
  const run = board?.runs.find((one) => one.id === id);
  const hidden = board !== undefined && run === undefined && board.total > board.runs.length;
  // Quantas já vieram, enquanto não está entre elas: cada leva nova pede a seguinte.
  const looked = hidden ? board.runs.length : undefined;
  useEffect(() => {
    if (looked !== undefined) more();
  }, [looked, more]);
  return { tests, run, hidden };
}

/** O que a janela mostra sem a execução: lendo, procurando ou que ela não está mais gravada. */
function Missing({
  tests,
  hidden,
}: {
  readonly tests: Tests;
  readonly hidden: boolean;
}): ReactElement {
  const wording = useWording();
  const { state } = tests;
  if (state.status === 'failed') return <Text tone="danger">{state.error.message}</Text>;
  return (
    <Text tone="faint">
      {state.status === 'loading' || hidden ? wording.loading : wording.board.gone}
    </Text>
  );
}

/**
 * Uma execução de testes numa janela dela, aberta da lista dos testes: o estado, quem pediu e as ações
 * em cima, e a saída ocupando o resto da janela. Acompanha a execução enquanto ela anda.
 */
export function RunWindowComponent({
  project,
  run: id,
  close,
  moves,
  agents = [],
  faceOf,
}: RunWindowProps): ReactElement {
  const wording = useWording();
  const places = usePlaces(project);
  const { tests, run, hidden } = useRun(project, id);
  const [error, setError] = useState<string>();
  const report = (failure: AppError | undefined): void => setError(failure?.message);
  const nameOf = useAskerName(agents);
  return (
    <Window
      fill
      header={
        <>
          <Text inline whole>
            {run === undefined ? wording.tests : wording.codeLine(run)}
          </Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <Sheet>
        {error !== undefined && <Text tone="danger">{error}</Text>}
        {run === undefined ? (
          <Missing hidden={hidden} tests={tests} />
        ) : (
          <RunDetailComponent
            face={<AskerFaceComponent agents={agents} faceOf={faceOf} run={run} />}
            key={run.id}
            name={nameOf(run)}
            onCancel={() => void tests.cancel(run.id).then(report)}
            onRun={(suites) => void tests.run(run.source, suites).then(report)}
            place={places.nameOf(run.source)}
            run={run}
          />
        )}
      </Sheet>
    </Window>
  );
}
