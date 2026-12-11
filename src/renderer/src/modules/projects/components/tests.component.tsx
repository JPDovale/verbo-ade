import { Fragment, useState, type ReactElement, type ReactNode } from 'react';
import {
  Matrix,
  type MatrixCell,
  type MatrixRow,
  type MatrixTone,
} from '../../../design-system/primitives/matrix.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Pill } from '../../../design-system/primitives/pill.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useAskerName } from '../hooks/use-asker-name.hook';
import { usePlaces } from '../hooks/use-places.hook';
import { useTests, type Tests } from '../hooks/use-tests.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';
import { RecipeComponent } from './recipe.component';
import { AskerFaceComponent, type FaceOf } from './asker-face.component';
import { VerdictComponent } from './verdict.component';

/** A execução ainda anda: esperando na fila ou rodando. */
function isLive(run: TestRun): boolean {
  return run.status === 'queued' || run.status === 'running';
}

/** Os filtros da lista das execuções, cada um com quem ele deixa ver. */
const FILTERS = {
  all: () => true,
  live: isLive,
  failed: (run: TestRun) => run.status === 'failed' || run.status === 'error',
  mine: (run: TestRun) => run.requester === null,
  agents: (run: TestRun) => run.requester !== null,
} as const satisfies Record<string, (run: TestRun) => boolean>;

type Filter = keyof typeof FILTERS;

/** As cores da legenda, na ordem em que aparecem. */
const LEGEND = [
  ['positive', 'passed'],
  ['reused', 'reused'],
  ['danger', 'failed'],
  ['active', 'running'],
  ['pending', 'waiting'],
  ['idle', 'skipped'],
] as const satisfies readonly (readonly [MatrixTone, keyof Wording['board']['legend']])[];

/** Como uma bateria está numa execução: o resultado ou, sem ele, se ainda vai rodar. */
function toneOf(run: TestRun, suite: string): MatrixTone {
  const result = run.results.find((one) => one.suite === suite);
  if (result === undefined) {
    if (!run.suites.includes(suite) || !isLive(run)) return 'idle';
    // As baterias rodam em ordem: a primeira sem resultado é a da vez.
    const next = run.suites.find((one) => !run.results.some((done) => done.suite === one));
    return run.status === 'running' && next === suite ? 'active' : 'pending';
  }
  if (result.status === 'passed') return result.reused === undefined ? 'positive' : 'reused';
  return result.status === 'skipped' ? 'idle' : 'danger';
}

export interface TestsProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Onde se trabalha agora (o projeto ou a cópia de um sandbox dele): de onde o código sai, de começo. */
  readonly place: string;
  /** Os agentes, para o rosto e o nome de quem pediu. */
  readonly agents?: readonly Agent[] | undefined;
  readonly faceOf?: FaceOf | undefined;
  /** Abre uma execução (o id) numa janela dela, com o detalhe e a saída. */
  readonly onOpen?: ((run: string) => void) | undefined;
}

/** O quadro dos testes, já lido: as vagas, as baterias e as execuções. */
type Board = Extract<Tests['state'], { readonly status: 'ready' }>['board'];

/** Uma casa da lista: como a bateria está na execução, dito para quem não vê a cor. */
function cellOf(run: TestRun, suite: string, words: Wording['board']): MatrixCell {
  const tone = toneOf(run, suite);
  const [, word] = LEGEND.find(([one]) => one === tone) ?? LEGEND[0];
  return { tone, label: `${suite}: ${words.legend[word]}` };
}

interface RunsProps {
  readonly board: Board;
  readonly agents: readonly Agent[];
  readonly faceOf?: FaceOf | undefined;
  readonly onOpen?: ((run: string) => void) | undefined;
  readonly onMore: () => void;
  /** Na linha dos filtros, à direita: de onde o código sai e o botão de rodar. */
  readonly launcher?: ReactNode;
}

/** O que monta cada linha: as palavras, como se diz um momento e o nome de quem pediu. */
interface RowTools {
  readonly wording: Wording;
  readonly moment: (ms: number) => string;
  readonly nameOf: (run: TestRun) => string;
}

/**
 * Uma linha da lista: o estado, quem pediu, o código e quando, e uma casa por bateria (quem pediu e o
 * código, cortados, aparecem inteiros ao passar o mouse).
 */
function rowOf(
  run: TestRun,
  { board, agents, faceOf, onOpen }: RunsProps,
  { wording, moment, nameOf }: RowTools,
): MatrixRow {
  const name = nameOf(run);
  return {
    id: run.id,
    label: `${name}: ${wording.runLine(run)}`,
    onPress: () => onOpen?.(run.id),
    cells: board.suites.map(({ id }) => cellOf(run, id, wording.board)),
    fields: [
      <Fragment key="state">
        <VerdictComponent label={wording.runStatus(run.status)} status={run.status} />
        <Text inline size="small">
          {wording.runState(run)}
        </Text>
      </Fragment>,
      <Fragment key="who">
        <AskerFaceComponent agents={agents} faceOf={faceOf} run={run} />
        <Text inline size="small" whole>
          {name}
        </Text>
      </Fragment>,
      <Text inline key="code" numeric size="small" tone="muted" whole>
        {wording.codeLine(run)}
      </Text>,
      <Text inline key="when" numeric size="small" tone="faint">
        {moment(Date.parse(run.created))}
      </Text>,
    ],
  };
}

/** Quantas há num filtro, como o servidor contou entre todas (não só as que já vieram). */
function countOf(board: Board, id: Filter): string | undefined {
  if (id === 'all') return String(board.total);
  const counted = board.counts?.[id];
  return counted === undefined ? undefined : String(counted);
}

/** A lista das execuções: os filtros, cada um com quantas o servidor contou, e uma linha por execução. */
function Runs(props: RunsProps): ReactElement {
  const wording = useWording();
  const { moment } = useFormats();
  const [filter, setFilter] = useState<Filter>('all');
  const nameOf = useAskerName(props.agents);
  const { board } = props;
  const words = wording.board;
  const shown = board.runs.filter(FILTERS[filter]);
  return (
    <Stack align="stretch" gap="medium">
      <Stack align="center" direction="row" gap="tiny" wrap>
        {(Object.keys(FILTERS) as Filter[]).map((id) => (
          <Pill
            count={countOf(board, id)}
            key={id}
            label={words.filters[id]}
            onPress={() => setFilter(id)}
            pressed={filter === id}
          />
        ))}
        <Spacer />
        {props.launcher}
      </Stack>
      {shown.length === 0 ? (
        <Text size="small" tone="faint">
          {board.runs.length === 0 ? wording.noRuns : words.none}
        </Text>
      ) : (
        <Matrix
          columns={board.suites.map(({ id }) => ({ short: id.slice(0, 2), name: id }))}
          fields={[
            { label: words.fields.state, size: 'small' },
            { label: words.fields.who, size: 'fill' },
            { label: words.fields.code, size: 'medium' },
            { label: words.fields.when, size: 'small' },
          ]}
          label={words.runs}
          legend={LEGEND.map(([tone, word]) => ({ tone, label: words.legend[word] }))}
          rows={shown.map((run) => rowOf(run, props, { wording, moment, nameOf }))}
        />
      )}
      {board.total > board.runs.length && (
        <Stack align="start">
          <Button onPress={props.onMore} variant="quiet">
            {wording.moreRuns(board.runs.length, board.total)}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}

/** Rodar os testes: de onde o código sai e o botão; num painel estreito, o seletor encolhe. */
function Launcher({
  project,
  place,
  onRun,
}: {
  readonly project: string;
  readonly place: string;
  readonly onRun: (source: string) => void;
}): ReactElement {
  const { board: words } = useWording();
  const places = usePlaces(project);
  const [source, setSource] = useState(place);
  return (
    <Stack align="center" direction="row" gap="small" shrink>
      <Dropdown
        items={places.paths.map((path) => ({
          id: path,
          content: <Text inline>{places.nameOf(path)}</Text>,
        }))}
        label={words.codeToTest}
        onChoose={setSource}
        selected={source}
        value={
          <Text inline size="small">
            {places.nameOf(source)}
          </Text>
        }
        variant="field"
      />
      <Button icon="test" onPress={() => onRun(source)} variant="primary">
        {words.run}
      </Button>
    </Stack>
  );
}

/**
 * Os testes de um projeto, numa janela: rodar todas (do código do projeto ou de um sandbox, como está)
 * e as execuções numa tabela com filtros: o estado, quem pediu, o código, quando e uma casa colorida
 * por bateria. Cada execução abre numa janela dela (o detalhe e a saída). Sem `tests` na receita, o
 * que fazer e a receita.
 */
export function TestsComponent({
  project,
  place,
  agents = [],
  faceOf,
  onOpen,
}: TestsProps): ReactElement {
  const wording = useWording();
  const tests = useTests(project);
  const [error, setError] = useState<string>();
  const { state } = tests;
  if (state.status === 'failed') return <Text tone="danger">{state.error.message}</Text>;
  if (state.status === 'loading') return <Text tone="faint">{wording.loading}</Text>;
  if (state.board.suites.length === 0)
    return (
      <Stack align="stretch" gap="medium">
        <Text tone="faint">{wording.noTests}</Text>
        <RecipeComponent project={project} />
      </Stack>
    );
  return (
    <Stack align="stretch" gap="small">
      <Text size="heading">{wording.board.runs}</Text>
      {error !== undefined && <Text tone="danger">{error}</Text>}
      <Runs
        agents={agents}
        board={state.board}
        faceOf={faceOf}
        launcher={
          <Launcher
            onRun={(source) =>
              void tests.run(source, []).then((failure) => setError(failure?.message))
            }
            place={place}
            project={project}
          />
        }
        onMore={tests.more}
        onOpen={onOpen}
      />
    </Stack>
  );
}
