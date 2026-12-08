import { useState, type ReactElement, type ReactNode } from 'react';
import { MasterDetail } from '../../../design-system/primitives/master-detail.primitive';
import {
  Matrix,
  type MatrixCell,
  type MatrixRow,
  type MatrixTone,
} from '../../../design-system/primitives/matrix.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Pill } from '../../../design-system/primitives/pill.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
import { useTests, type Tests } from '../hooks/use-tests.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';
import { RecipeComponent } from './recipe.component';
import { isLive } from './run.component';
import { RunDetailComponent } from './run-detail.component';
import { VerdictComponent } from './verdict.component';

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

/** Quem pediu: o rosto e o nome (a pessoa, o agente do chat ou, sem saber, uma conversa). */
function whoOf(
  run: TestRun,
  agents: readonly Agent[],
  board: Wording['board'],
): { readonly face: ReactNode; readonly name: string } {
  if (run.requester === null)
    return { face: <Icon name="subscription" size="small" tone="faint" />, name: board.you };
  const agent = agents.find((one) => one.slug === run.agent);
  if (agent === undefined)
    return {
      face: <Icon name="agents" size="small" tone="faint" />,
      name: run.agent ?? board.aChat,
    };
  return {
    face: (
      <Mascot
        color={agent.avatar?.color ?? 'yellow'}
        seed={agent.slug}
        shape={agent.avatar?.shape ?? 'classic'}
        size="small"
      />
    ),
    name: agent.name,
  };
}

export interface TestsProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Onde se trabalha agora (o projeto ou a cópia de um sandbox dele): de onde o código sai, de começo. */
  readonly place: string;
  /** Os agentes, para o rosto e o nome de quem pediu. */
  readonly agents?: readonly Agent[] | undefined;
}

/** O quadro dos testes, já lido: as vagas, as baterias e as execuções. */
type Board = Extract<Tests['state'], { readonly status: 'ready' }>['board'];

/** Uma casa da lista: como a bateria está na execução, dito para quem não vê a cor. */
function cellOf(run: TestRun, suite: string, words: Wording['board']): MatrixCell {
  const tone = toneOf(run, suite);
  const [, word] = LEGEND.find(([one]) => one === tone) ?? LEGEND[0];
  return { tone, label: `${suite}: ${words.legend[word]}` };
}

/** Uma linha da lista: o estado, quem pediu, o código e quando, e uma casa por bateria. */
function rowOf(
  run: TestRun,
  { board, agents, open, onOpen }: Pick<RunsProps, 'board' | 'agents' | 'open' | 'onOpen'>,
  wording: Wording,
  moment: (ms: number) => string,
): MatrixRow {
  const who = whoOf(run, agents, wording.board);
  return {
    id: run.id,
    label: `${who.name}: ${wording.runLine(run)}`,
    selected: run.id === open,
    onPress: () => onOpen(run.id),
    cells: board.suites.map(({ id }) => cellOf(run, id, wording.board)),
    lead: (
      <>
        <VerdictComponent label={wording.runStatus(run.status)} status={run.status} />
        {who.face}
        <Text inline size="small">
          {who.name}
        </Text>
        <Text inline numeric size="small" tone="faint">
          {`${wording.codeLine(run)} · ${moment(Date.parse(run.created))}`}
        </Text>
      </>
    ),
  };
}

interface RunsProps {
  readonly board: Board;
  readonly agents: readonly Agent[];
  /** A execução aberta, marcada na lista. */
  readonly open: string | undefined;
  readonly onOpen: (run: string) => void;
  readonly onMore: () => void;
}

/** A lista das execuções: os filtros (com quantas cada um mostra) e uma linha por execução. */
function Runs(props: RunsProps): ReactElement {
  const wording = useWording();
  const { moment } = useFormats();
  const [filter, setFilter] = useState<Filter>('all');
  const { board } = props;
  const words = wording.board;
  const shown = board.runs.filter(FILTERS[filter]);
  const running = board.runs.filter((run) => run.status === 'running').length;
  const queued = board.runs.filter((run) => run.status === 'queued').length;
  return (
    <Stack align="stretch" gap="small">
      <Stack align="center" direction="row" gap="small" wrap>
        <Text inline size="heading">
          {words.runs}
        </Text>
        <Text inline size="small" tone="muted">
          {running + queued === 0 ? words.idle : words.now(String(running), String(queued))}
        </Text>
      </Stack>
      <Stack direction="row" gap="tiny" wrap>
        {(Object.keys(FILTERS) as Filter[]).map((id) => (
          <Pill
            count={String(board.runs.filter(FILTERS[id]).length)}
            key={id}
            label={words.filters[id]}
            onPress={() => setFilter(id)}
            pressed={filter === id}
          />
        ))}
      </Stack>
      {shown.length === 0 ? (
        <Text size="small" tone="faint">
          {board.runs.length === 0 ? wording.noRuns : words.none}
        </Text>
      ) : (
        <Matrix
          columns={board.suites.map(({ id }) => ({ short: id.slice(0, 2), name: id }))}
          heading={words.heading}
          label={words.runs}
          legend={LEGEND.map(([tone, word]) => ({ tone, label: words.legend[word] }))}
          rows={shown.map((run) => rowOf(run, props, wording, moment))}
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

/** O nome de um lugar de onde o código sai: o projeto, a branch (ou o nome) de um sandbox, a pasta. */
function usePlaces(project: string): {
  readonly paths: readonly string[];
  readonly nameOf: (path: string) => string;
} {
  const { board } = useWording();
  const own = useSandboxes().of(project);
  return {
    paths: [project, ...own.map((sandbox) => sandbox.path)],
    nameOf: (path) => {
      if (path === project) return board.project;
      const sandbox = own.find((one) => one.path === path);
      const name = sandbox?.branch ?? sandbox?.name;
      return name === undefined
        ? (path.split(/[\\/]/).filter(Boolean).at(-1) ?? path)
        : board.sandbox(name);
    },
  };
}

/**
 * O bloco de rodar, dito para quem chega agora: o que rodar faz, qual código vai ser testado (o do
 * projeto ou o de um sandbox), o botão que diz quantas baterias roda, e quais são elas e quantas
 * execuções rodam ao mesmo tempo.
 */
function Toolbar({
  project,
  place,
  board,
  onRun,
}: {
  readonly project: string;
  readonly place: string;
  readonly board: Board;
  readonly onRun: (source: string) => void;
}): ReactElement {
  const wording = useWording();
  const { number } = useFormats();
  const places = usePlaces(project);
  const [source, setSource] = useState(place);
  const words = wording.board;
  const count = board.suites.length;
  const names = board.suites.map((suite) => suite.name ?? suite.id).join(', ');
  return (
    <Card>
      <Row>
        <Stack align="stretch" fill gap="tiny">
          <Text size="heading">{words.title}</Text>
          <Text size="small" tone="muted">
            {words.intro}
          </Text>
        </Stack>
      </Row>
      <Row>
        <Text inline size="small" tone="muted">
          {words.codeToTest}
        </Text>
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
        <Spacer />
        <Button icon="test" onPress={() => onRun(source)} variant="primary">
          {words.runSuites(number(count), count)}
        </Button>
      </Row>
      <Row>
        <Text size="small" tone="faint">
          {`${words.suites(names)} · ${wording.testsDetail(board.parallel)}`}
        </Text>
      </Row>
    </Card>
  );
}

/** O quadro lido: rodar, a lista e o detalhe da execução escolhida (larga, a mais nova de começo). */
function BoardView({
  project,
  place,
  agents,
  tests,
  board,
}: Pick<TestsProps, 'project' | 'place'> & {
  readonly agents: readonly Agent[];
  readonly tests: Tests;
  readonly board: Board;
}): ReactElement {
  const wording = useWording();
  const places = usePlaces(project);
  const [chosen, setChosen] = useState<string>();
  const [error, setError] = useState<string>();
  const report = (failure: AppError | undefined): void => setError(failure?.message);
  const detailOf = (run: TestRun): ReactElement => {
    const who = whoOf(run, agents, wording.board);
    return (
      <RunDetailComponent
        face={who.face}
        key={run.id}
        name={who.name}
        onCancel={() => void tests.cancel(run.id).then(report)}
        onRun={(suites) => void tests.run(run.source, suites).then(report)}
        place={places.nameOf(run.source)}
        run={run}
      />
    );
  };
  const selected = board.runs.find((run) => run.id === chosen);
  const newest = board.runs[0];
  return (
    <Stack align="stretch" gap="medium">
      <Toolbar
        board={board}
        onRun={(source) => void tests.run(source, []).then(report)}
        place={place}
        project={project}
      />
      {error !== undefined && <Text tone="danger">{error}</Text>}
      <MasterDetail
        back={{ label: wording.board.back, onPress: () => setChosen(undefined) }}
        detail={selected && detailOf(selected)}
        fallback={newest && detailOf(newest)}
        master={
          <Runs
            agents={agents}
            board={board}
            onMore={tests.more}
            onOpen={setChosen}
            open={chosen ?? newest?.id}
          />
        }
      />
    </Stack>
  );
}

/**
 * Os testes de um projeto, numa janela: rodar todas (do código do projeto ou de um sandbox, como está),
 * e as execuções numa lista em que cada bateria é uma casa colorida, com filtros; escolher uma mostra
 * o detalhe (as baterias, a barra do tempo e a saída). Larga, a lista e o detalhe ficam lado a lado (a
 * mais nova aberta); estreita, um de cada vez. Sem `tests` na receita, o que fazer e a receita.
 */
export function TestsComponent({ project, place, agents = [] }: TestsProps): ReactElement {
  const wording = useWording();
  const tests = useTests(project);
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
    <BoardView agents={agents} board={state.board} place={place} project={project} tests={tests} />
  );
}
