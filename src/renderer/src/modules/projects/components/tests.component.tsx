import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useTests } from '../hooks/use-tests.hook';
import { useWording } from '../hooks/use-wording.hook';
import { RecipeComponent } from './recipe.component';
import { RunComponent } from './run.component';

/**
 * Os testes de um projeto, numa janela: quantos rodam ao mesmo tempo e as baterias, o botão de
 * rodar todas (o código de onde se trabalha agora, como está), e a fila com as execuções (as dos
 * agentes também), das mais novas, trazendo mais sob pedido (todas ficam gravadas). Sem `tests` na receita, o que fazer e a receita para escrever.
 */
export function TestsComponent({
  project,
  place,
}: {
  /** A raiz do projeto. */
  readonly project: string;
  /** Onde se trabalha agora (o projeto ou a cópia de um sandbox dele): o código que vai ser testado. */
  readonly place: string;
}): ReactElement {
  const wording = useWording();
  const tests = useTests(project);
  const [error, setError] = useState<string | undefined>();
  const { state } = tests;
  if (state.status === 'failed') return <Text tone="danger">{state.error.message}</Text>;
  if (state.status === 'loading') return <Text tone="faint">{wording.loading}</Text>;
  const { board } = state;
  if (board.suites.length === 0)
    return (
      <Stack align="stretch" gap="medium">
        <Text tone="faint">{wording.noTests}</Text>
        <RecipeComponent project={project} />
      </Stack>
    );
  return (
    <Stack align="stretch" gap="medium">
      <Text size="small" tone="faint">
        {`${wording.testsDetail(board.parallel)} · ${board.suites.map((suite) => suite.id).join(', ')}`}
      </Text>
      <Stack direction="row" gap="small" align="center">
        <Button
          icon="test"
          onPress={() => void tests.run(place, []).then((failure) => setError(failure?.message))}
          variant="primary"
        >
          {wording.runTests}
        </Button>
        <Text size="small" tone="faint">
          {wording.runFrom(place)}
        </Text>
      </Stack>
      {error !== undefined && <Text tone="danger">{error}</Text>}
      <Field title={wording.tests}>
        {board.runs.length === 0 && (
          <Text size="small" tone="faint">
            {wording.noRuns}
          </Text>
        )}
        {board.runs.map((run) => (
          <RunComponent key={run.id} onCancel={() => void tests.cancel(run.id)} run={run} />
        ))}
        {board.total > board.runs.length && (
          <Stack align="start">
            <Button onPress={tests.more} variant="quiet">
              {wording.moreRuns(board.runs.length, board.total)}
            </Button>
          </Stack>
        )}
      </Field>
    </Stack>
  );
}
