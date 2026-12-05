import type { ContextPart } from '../../../../../shared/schemas/chat.schema';
import type { Provider } from '../../../../../shared/schemas/connection.schema';
import type { SandboxStatus, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import type {
  HumanInteractions,
  PullDetails,
  PullEvent,
  PullVerdict,
} from '../../../../../shared/schemas/metrics.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { Queue } from './use-queue.hook';

interface MetricsWording {
  readonly title: string;
  readonly of: (project: string) => string;
  readonly empty: string;
  readonly tasks: string;
  readonly acceptance: string;
  readonly median: string;
  readonly perDay: string;
  readonly taskCount: (count: number, formatted: string) => string;
  readonly interactionsPerPull: string;
  readonly messages: string;
  readonly answers: string;
  readonly noInteractions: string;
  /** O gráfico dos PRs que os agentes abriram e dos mergeados, por semana. */
  readonly pullsPerWeek: string;
  readonly openedPulls: string;
  readonly mergedPulls: string;
  readonly closedPulls: string;
  readonly weekOf: (day: string) => string;
  readonly executionCount: (count: number, formatted: string) => string;
  readonly round: (index: string, when: string, took: string) => string;
  readonly byAgent: string;
  readonly input: string;
  readonly output: string;
  readonly cacheRead: string;
  readonly cacheWrite: string;
  readonly tokens: (count: string) => string;
  readonly calls: (count: number, formatted: string) => string;
  readonly failures: (count: number, formatted: string) => string;
  readonly measured: (measured: string, total: string) => string;
  readonly history: string;
  /** A marca de uma tarefa de iteração (a pessoa com o agente numa worktree, sem orquestrador). */
  readonly iteration: string;
  readonly more: string;
  readonly running: string;
  readonly evalRounds: (total: string, failed: string) => string;
  readonly callStatus: Readonly<Record<'succeeded' | 'failed' | 'interrupted', string>>;
  readonly verdicts: Readonly<Record<PullVerdict, string>>;
  readonly pullRequests: string;
  readonly openPull: (number: string) => string;
  readonly openedByAgent: string;
  readonly existingPull: string;
  readonly interactions: string;
  readonly interactionsDetail: (interactions: HumanInteractions) => string;
  readonly unmeasured: string;
  readonly events: Readonly<Record<PullEvent['kind'], string>>;
  readonly observingUntil: (date: string) => string;
  readonly openHint: string;
  /** O PR como a hospedagem do código o vê agora, no cartão dele. */
  readonly details: {
    readonly loading: string;
    readonly draft: string;
    readonly by: (author: string) => string;
    readonly files: (count: number, formatted: string) => string;
    readonly commits: (count: number, formatted: string) => string;
    readonly added: (lines: string) => string;
    readonly removed: (lines: string) => string;
    readonly checks: string;
    readonly checksDetail: (checks: PullDetails['checks']) => string;
    readonly noChecks: string;
    readonly review: string;
    readonly reviews: Readonly<Record<PullDetails['review'], string>>;
    readonly comments: string;
  };
}

/**
 * Os textos dos projetos: a lista deles na barra lateral, como cada agente roda para a pessoa, a
 * branch base e os sandboxes.
 */
export interface Wording {
  /** O nome da escolha de onde um chat, um agente ou uma sala novos vão existir. */
  readonly space: string;
  /** O "+" de um grupo da barra. */
  readonly newProject: string;
  readonly newChatIn: (name: string) => string;
  /** A pasta de configuração do usuário, fora de qualquer projeto. */
  readonly personal: string;
  readonly personalDetail: string;
  readonly openProject: string;
  readonly closeProject: (name: string) => string;
  /** O projeto sem `user.name` no git: a pessoa não tem arquivo em `.verbo/people/`. */
  readonly noPerson: string;
  readonly projectsFailed: string;
  readonly howYouRun: string;
  readonly projectDefault: string;
  readonly yours: string;
  readonly change: string;
  readonly useThis: string;
  readonly backToDefault: string;
  /** O provedor com que o agente roda para a pessoa não tem conta conectada nesta máquina. */
  readonly noAccountFor: (provider: Provider) => string;
  readonly whoYouAre: (person: string) => string;
  readonly noPersonHint: string;
  /** As configurações do projeto: a branch base e com que conta cada agente roda para a pessoa. */
  readonly projectSettings: string;
  readonly yourSettingsHint: string;
  readonly account: string;
  /** O agente roda num provedor em que a pessoa tem mais de uma conta e não escolheu nenhuma. */
  readonly pending: string;
  readonly pendingHint: (provider: Provider) => string;
  /** Onde a pessoa escolhe a conta do agente pendente. */
  readonly pendingWhere: string;
  /** A única conta do provedor: não há o que escolher. */
  readonly onlyAccount: (label: string) => string;
  readonly noAccount: (provider: Provider) => string;
  readonly connect: string;
  readonly noAgents: string;
  /** A branch de onde os sandboxes saem quando não se diz outra. */
  readonly base: string;
  readonly baseHint: string;
  readonly branchesFailed: string;
  readonly sandboxes: string;
  readonly worktrees: string;
  readonly startSandbox: (branch: string) => string;
  readonly noSandboxes: string;
  readonly newSandbox: string;
  /**
   * O quanto um sandbox gasta agora, para quem não vê as barras: a CPU (em % da máquina) e a memória
   * (em bytes, da total da máquina).
   */
  readonly usage: (cpu: number, memory: number, total: number) => string;
  /** O título do consumo (a linha na janela do sandbox, a dica das barras). */
  readonly usageTitle: string;
  /** O nome da CPU, na legenda da dica. */
  readonly cpuName: string;
  /** O nome da memória, na legenda da dica. */
  readonly memoryName: string;
  /** A CPU gasta, em % da máquina inteira (todos os núcleos). */
  readonly cpuShare: (cpu: number) => string;
  /** A memória gasta e a da máquina. */
  readonly memoryShare: (memory: number, total: number) => string;
  /** Quantos sandboxes do projeto estão no ar. */
  readonly upCount: (up: number) => string;
  /** O título dos serviços dos composes, na seção do sandbox, e o que as caixas querem dizer. */
  /** A caixa de um serviço: subir ele na próxima subida. */
  readonly chooseContainer: (name: string) => string;
  /** Um serviço desmarcado que sobe porque um marcado depende dele. */
  readonly neededContainer: string;
  /** Parar só o container de um serviço. */
  readonly stopContainer: (name: string) => string;
  /** O ponto de um serviço no ar, e o de um parado. */
  readonly containerUp: string;
  readonly containerDown: string;
  /** O nome do limite de sandboxes no ar ao mesmo tempo, no projeto. */
  readonly limit: string;
  /** Sem limite de sandboxes no ar. */
  readonly noLimit: string;
  /** Uma frase sobre o limite: os de fora esperam na fila e sobem sozinhos. */
  readonly limitHint: string;
  readonly openSandbox: (name: string) => string;
  /** Os sandboxes de um projeto numa linha: quantos estão no ar e quantos sobem, esperam ou param. */
  readonly sandboxesLine: (up: number, moving: number) => string;
  readonly status: (status: SandboxStatus) => string;
  readonly runFolder: string;
  readonly runHint: string;
  /** Sem branch, a cópia fica solta (HEAD solto) na referência de onde sai. */
  readonly createSandbox: string;
  readonly creating: string;
  readonly start: string;
  readonly stop: string;
  readonly removeSandbox: string;
  readonly folder: string;
  readonly ports: string;
  /** O nome de uma porta: o serviço e a porta do container, nas de um compose; senão, a variável. */
  readonly portName: (variable: string) => string;
  readonly openPort: (port: number) => string;
  /** Abrir a porta de um serviço dos composes, com a porta dele dentro do container. */
  readonly openServicePort: (port: number, target: string) => string;
  readonly openTerminal: string;
  readonly address: string;
  /** A seção lateral de um chat: o sandbox em que ele trabalha e os testes. */
  readonly dock: string;
  readonly hideDock: string;
  readonly showDock: string;
  /** A janela de contexto de cada agente da conversa. */
  readonly contextWindow: string;
  /** O nome de cada parte da janela (e do espaço livre). */
  readonly contextParts: Readonly<Record<ContextPart | 'free', string>>;
  /** Quanto da janela está em uso: os tokens (já formatados), a janela e a porcentagem. */
  readonly contextUsed: (used: string, limit?: string, share?: number) => string;
  /** Um agente da conversa ainda sem leitura da janela: ela chega no fim do turno dele. */
  readonly contextPending: string;
  /** A janela lida só pelo total: a leitura não veio em partes (o Codex só dá o total). */
  readonly contextTotalOnly: string;
  /** A janela lida no meio do turno: só o total da última resposta, as partes no fim dele. */
  readonly contextLive: string;
  readonly branch: string;
  readonly detached: (from: string) => string;
  readonly output: string;
  readonly noOutput: string;
  readonly sandboxGone: string;
  readonly recipe: string;
  readonly recipeHint: string;
  readonly recipeSuggested: string;
  readonly saveRecipe: string;
  readonly recipeSaved: string;
  readonly needsRecipe: string;
  readonly tests: string;
  readonly metrics: MetricsWording;
  readonly loading: string;
  readonly testsDetail: (parallel: number) => string;
  readonly noTests: string;
  readonly runTests: string;
  readonly runFrom: (place: string) => string;
  readonly cancelRun: string;
  readonly noRuns: string;
  readonly testsFailed: (why: string) => string;
  readonly moreRuns: (shown: number, total: number) => string;
  readonly runStatus: (status: TestRun['status']) => string;
  readonly runLine: (run: TestRun) => string;
  /** Só o estado da execução (com quantas estão na frente, na fila), sem a vaga. */
  readonly runState: (run: TestRun) => string;
  /** Quantos itens a execução tem. */
  readonly suiteCount: (count: number) => string;
  readonly suiteLine: (result: TestRun['results'][number]) => string;
  /** Quanto uma bateria levou (a pulada diz que foi pulada; a do cache, de onde veio). */
  readonly took: (result: TestRun['results'][number]) => string;
  readonly suiteStatus: (status: TestRun['results'][number]['status']) => string;
  readonly waiting: string;
  /** Abrir a saída na parte de uma bateria, dizendo como ela está. */
  readonly openSuite: (suite: string, state: string) => string;
  readonly openOutput: string;
  /** Quem pediu a execução: o agente (quando se sabe) e a conversa dele. */
  readonly askedBy: (agent: string | undefined, chat: string) => string;
  readonly byYou: string;
  /** A fila de testes de um projeto numa linha: quantas rodam, quantas esperam, as baterias que faltam e as falhas. */
  readonly queueLine: (queue: Queue) => string;
  /** Quem pediu quando foi a pessoa. */
  readonly you: string;
}

const PROVIDERS: Readonly<Record<Provider, string>> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
};

const STATUS_EN: Readonly<Record<SandboxStatus, string>> = {
  stopped: 'stopped',
  queued: 'queued',
  preparing: 'preparing',
  starting: 'starting',
  running: 'running',
  stopping: 'stopping',
  failed: 'failed',
};

const STATUS_PT: Readonly<Record<SandboxStatus, string>> = {
  stopped: 'parado',
  queued: 'na fila',
  preparing: 'preparando',
  starting: 'subindo',
  running: 'no ar',
  stopping: 'parando',
  failed: 'caiu',
};

/** O nome de uma porta, igual nos dois idiomas: `postgres · 5432`, ou a variável. */
function portName(variable: string): string {
  const compose = /^COMPOSE_(.+?)_(\d+)(?:_\d+)?$/.exec(variable);
  const [, service, target] = compose ?? [];
  if (service === undefined || target === undefined) return variable;
  return `${service.toLowerCase().replaceAll('_', '-')} · ${target}`;
}

const RUN_EN: Readonly<Record<TestRun['status'], string>> = {
  queued: 'queued',
  running: 'running',
  passed: 'passed',
  failed: 'failed',
  cancelled: 'cancelled',
  error: 'error',
};

const RUN_PT: Readonly<Record<TestRun['status'], string>> = {
  queued: 'na fila',
  running: 'rodando',
  passed: 'passou',
  failed: 'falhou',
  cancelled: 'cancelada',
  error: 'erro',
};

function stateEn(run: TestRun): string {
  return `${RUN_EN[run.status]}${run.status === 'queued' ? ` (${String(run.ahead)} ahead)` : ''}${run.slot === null ? '' : ` · slot ${String(run.slot)}`}`;
}

function statePt(run: TestRun): string {
  return `${RUN_PT[run.status]}${run.status === 'queued' ? ` (${String(run.ahead)} na frente)` : ''}${run.slot === null ? '' : ` · vaga ${String(run.slot)}`}`;
}

/** Os números com o nome de cada um, só os que não são zero (`2 no ar · 1 mudando`). */
function counts(values: readonly number[], names: readonly string[]): string {
  return values
    .flatMap((value, at) => (value === 0 ? [] : [`${String(value)} ${names[at] ?? ''}`]))
    .join(' · ');
}

/**
 * A linha da fila de testes: rodando, na fila, baterias que faltam e falhas, só as que têm algo.
 * `words` traz, separados por `|`, o singular e o plural de cada uma, nessa ordem.
 */
function counted({ running, queued, suites }: Queue, words: string): string {
  const values = [running.length, queued.length, suites.pending, suites.failed];
  const names = words.split('|');
  const named = values.map((count, at) => names[at * 2 + (count === 1 ? 0 : 1)] ?? '');
  return counts(values, named);
}

/** Um tempo como se lê: segundos até um minuto, depois minutos, depois horas. */
function duration(seconds: number): string {
  if (seconds > 0 && seconds < 1) return '<1s';
  const whole = Math.round(seconds);
  if (whole < 60) return `${String(whole)}s`;
  if (whole < 3600) {
    const rest = whole % 60;
    return `${String(Math.floor(whole / 60))}min${rest === 0 ? '' : ` ${String(rest)}s`}`;
  }
  const minutes = Math.floor((whole % 3600) / 60);
  return `${String(Math.floor(whole / 3600))}h${minutes === 0 ? '' : ` ${String(minutes)}min`}`;
}

/** Quanto uma bateria levou e, se veio do cache, de qual execução (`from` é a palavra). */
const spent = (result: TestRun['results'][number], from: string): string =>
  duration(result.seconds) + (result.reused === undefined ? '' : ` · ${from} ${result.reused}`);

const SUITE_EN: Readonly<Record<TestRun['results'][number]['status'], string>> = {
  passed: 'passed',
  failed: 'failed',
  timeout: 'timed out',
  skipped: 'skipped',
};

const SUITE_PT: Readonly<Record<TestRun['results'][number]['status'], string>> = {
  passed: 'passou',
  failed: 'falhou',
  timeout: 'passou do limite',
  skipped: 'pulada',
};

/** A memória de um jeito curto: em GB a partir de 1 GB (uma casa), senão em MB. */
function memoryOf(bytes: number, locale: string): string {
  const gigabytes = bytes / 1024 ** 3;
  if (gigabytes >= 1)
    return `${gigabytes.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} GB`;
  return `${Math.round(bytes / 1024 ** 2).toLocaleString(locale)} MB`;
}

/** A CPU em porcentagem da máquina: uma casa abaixo de 10%, senão sem casas. */
function cpuOf(cpu: number, locale: string): string {
  const digits = cpu < 10 ? 1 : 0;
  return `${cpu.toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`;
}

const EN: Wording = {
  space: 'Space',
  newProject: 'New project',
  newChatIn: (name) => `New chat in ${name}`,
  personal: 'Personal',
  personalDetail: '~/.verbo-ade',
  openProject: 'Open project',
  closeProject: (name) => `Close ${name}`,
  noPerson: 'no git user.name',
  projectsFailed: 'Could not read the projects.',
  howYouRun: 'How you run it',
  projectDefault: 'Project default',
  yours: 'Yours',
  change: 'Change',
  useThis: 'Use this runtime',
  backToDefault: 'Back to the default',
  noAccountFor: (provider) =>
    `No ${PROVIDERS[provider]} account is connected here: pick another provider below or connect one.`,
  whoYouAre: (person) => `Saved in .verbo/people/${person}.yaml, versioned with the project.`,
  noPersonHint: 'Git does not say who you are here: set git config user.name to choose your own.',
  projectSettings: 'Project settings',
  yourSettingsHint:
    'Which account each agent of this project uses for you, when you have more than one of its provider.',
  account: 'Account',
  pending: 'Pending: choose the account',
  pendingHint: (provider) =>
    `You have more than one ${PROVIDERS[provider]} account: the agent only runs once you choose one.`,
  pendingWhere: 'Choose it in Project settings: right-click the project in the sidebar.',
  onlyAccount: (label) => `${label}, the only account of this provider`,
  noAccount: (provider) => `No ${PROVIDERS[provider]} account is connected here.`,
  connect: 'Connect an account',
  noAgents: 'This project has no agents yet.',
  base: 'Base branch',
  baseHint: 'Where new sandboxes start from. Saved in .verbo/verbo.yaml, for the whole team.',
  branchesFailed: 'Could not read the branches.',
  sandboxes: 'Sandboxes',
  worktrees: 'Worktrees',
  startSandbox: (branch) => `Start a sandbox on ${branch}`,
  noSandboxes: 'No sandboxes yet.',
  newSandbox: 'New sandbox',
  usage: (cpu, memory, total) =>
    `CPU ${cpuOf(cpu, 'en')} of the machine · memory ${memoryOf(memory, 'en')} of ${memoryOf(total, 'en')}`,
  usageTitle: 'Usage',
  cpuName: 'CPU',
  memoryName: 'Memory',
  cpuShare: (cpu) => `${cpuOf(cpu, 'en')} of the machine`,
  memoryShare: (memory, total) => `${memoryOf(memory, 'en')} of ${memoryOf(total, 'en')}`,
  upCount: (up) => `${String(up)} running`,
  chooseContainer: (name) => `Start ${name} next time`,
  neededContainer: 'dependency',
  stopContainer: (name) => `Stop ${name}`,
  containerUp: 'running',
  containerDown: 'stopped',
  limit: 'Running at once',
  noLimit: 'No limit',
  limitHint: 'On this machine. The ones past the limit wait in line and start on their own.',
  openSandbox: (name) => `Open ${name}`,
  sandboxesLine: (up, moving) => counts([up, moving], ['up', 'changing']),
  status: (status) => STATUS_EN[status],
  runFolder: 'Folder',
  runHint:
    'The application starts in this folder, on the branch it is on: no copy and no new branch. Ports and containers of its own keep it apart from the other runs.',
  createSandbox: 'Start here',
  creating: 'Starting…',
  start: 'Start',
  stop: 'Stop',
  removeSandbox: 'Delete sandbox',
  folder: 'Folder',
  ports: 'Ports',
  portName,
  openPort: (port) => `Open port ${String(port)} in the browser`,
  openServicePort: (port, target) =>
    `Open port ${String(port)} (the service's ${target}) in the browser`,
  openTerminal: 'Terminal',
  dock: 'Environment',
  hideDock: 'Hide environment',
  showDock: 'Show environment',
  contextWindow: 'Context window',
  contextParts: {
    system: 'System',
    mcp: 'MCP',
    agents: 'Agents',
    memory: 'Memory',
    skills: 'Skills',
    messages: 'Messages',
    buffer: 'Compaction reserve',
    free: 'Free',
  },
  contextUsed: (used, limit, share) =>
    limit === undefined ? used : `${used} / ${limit} · ${String(share)}%`,
  contextPending: 'No reading yet: it arrives when its turn ends.',
  contextTotalOnly:
    'Total only: this reading did not come split into parts (Codex only gives the total).',
  contextLive: 'During the turn: the total of the last answer; the parts arrive when it ends.',
  address: 'Address',
  branch: 'Branch',
  detached: (from) => `detached at ${from}`,
  output: 'Output',
  noOutput: 'Nothing yet.',
  sandboxGone: 'This sandbox no longer exists.',
  recipe: 'How the app starts',
  recipeHint:
    'The recipe in .verbo/sandbox.yaml, versioned with the project. Every sandbox gets its own ports in the port variables.',
  recipeSuggested:
    'The project has no recipe yet: this one was mapped from the repository. Adjust it and save.',
  saveRecipe: 'Save recipe',
  recipeSaved: 'Recipe saved.',
  needsRecipe: 'Write the recipe below to start it.',
  tests: 'Tests',
  metrics: {
    title: 'Project metrics',
    of: (project) => `Metrics for ${project}`,
    empty: 'No completed tasks recorded for this project yet.',
    tasks: 'Tasks',
    acceptance: 'Acceptance',
    median: 'Median duration',
    perDay: 'Tasks per day',
    taskCount: (count, formatted) => `${formatted} ${count === 1 ? 'task' : 'tasks'}`,
    interactionsPerPull: 'Human interactions per PR',
    messages: 'Messages',
    answers: 'Answers',
    noInteractions: 'No PR opened by an agent with measured interactions yet.',
    pullsPerWeek: 'PRs opened, merged and closed per week',
    openedPulls: 'Opened',
    mergedPulls: 'Merged',
    closedPulls: 'Closed unmerged',
    weekOf: (day) => `Week of ${day}`,
    executionCount: (count, formatted) =>
      `${formatted} ${count === 1 ? 'execution' : 'executions'}`,
    round: (index, when, took) => `Execution ${index} · ${when} · ${took}`,
    byAgent: 'Tokens by agent',
    input: 'Input',
    output: 'Output',
    cacheRead: 'Cache read',
    cacheWrite: 'Cache write',
    tokens: (count) => `${count} tokens`,
    calls: (count, formatted) => `${formatted} ${count === 1 ? 'call' : 'calls'}`,
    failures: (count, formatted) => `${formatted} ${count === 1 ? 'failure' : 'failures'}`,
    measured: (measured, total) => `${measured} of ${total} turns metered`,
    history: 'History',
    iteration: 'iteration',
    more: 'Show more executions',
    running: 'Running',
    evalRounds: (total, failed) => `${total} eval rounds · ${failed} failed`,
    callStatus: { succeeded: 'Succeeded', failed: 'Failed', interrupted: 'Interrupted' },
    verdicts: {
      'no-pr': 'No PR',
      open: 'Open',
      closed: 'Closed',
      observing: 'Merged · observing',
      'needs-review': 'Needs review',
      accepted: 'Accepted',
      reverted: 'Reverted',
      fixed: 'Fixed after merge',
    },
    pullRequests: 'Pull requests',
    openPull: (number) => `Open pull request #${number}`,
    openedByAgent: 'Opened by the agent',
    existingPull: 'PR that already existed',
    interactions: 'Human interactions before opening',
    interactionsDetail: ({ messages, answers }) =>
      `${String(messages + answers)} · ${String(messages)} ${messages === 1 ? 'message' : 'messages'}, ${String(answers)} ${answers === 1 ? 'answer' : 'answers'}`,
    unmeasured: 'unmeasured',
    events: {
      closed: 'Closed',
      reopened: 'Reopened',
      merged: 'Merged',
      reverted: 'Reverted',
      fixed: 'Fixed',
      'suspected-fix': 'Possible fix',
      observed: 'Checked',
    },
    observingUntil: (date) => `Observing until ${date}`,
    openHint: 'Click to open',
    details: {
      loading: 'Reading the pull request…',
      draft: 'Draft',
      by: (author) => `by ${author}`,
      files: (count, formatted) => `${formatted} ${count === 1 ? 'file' : 'files'}`,
      commits: (count, formatted) => `${formatted} ${count === 1 ? 'commit' : 'commits'}`,
      added: (lines) => `${lines} lines added`,
      removed: (lines) => `${lines} lines removed`,
      checks: 'Checks',
      checksDetail: ({ passed, failed, pending }) =>
        [
          `${String(passed)} passed`,
          failed > 0 ? `${String(failed)} failed` : '',
          pending > 0 ? `${String(pending)} running` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      noChecks: 'none',
      review: 'Review',
      reviews: {
        approved: 'Approved',
        'changes-requested': 'Changes requested',
        commented: 'Commented',
        none: 'Not reviewed',
      },
      comments: 'Comments',
    },
  },
  loading: 'Loading…',
  testsDetail: (parallel) => `Up to ${String(parallel)} at a time, each in a copy of its own`,
  noTests: 'The project does not say what its tests are yet: write `tests` in the recipe below.',
  runTests: 'Run all',
  runFrom: (place) => `The code of ${place}, as it is now.`,
  cancelRun: 'Cancel',
  noRuns: 'No runs yet.',
  testsFailed: (why) => `Could not read the tests (restart the app if it was just updated): ${why}`,
  moreRuns: (shown, total) => `Show more (${String(shown)} of ${String(total)})`,
  runStatus: (status) => RUN_EN[status],
  runLine: (run) => `${run.branch ?? 'detached'} · ${stateEn(run)}`,
  runState: (run) =>
    `${RUN_EN[run.status]}${run.status === 'queued' ? ` (${String(run.ahead)} ahead)` : ''}`,
  suiteCount: (count) => (count === 1 ? '1 item' : `${String(count)} items`),
  suiteLine: (result) =>
    `${result.suite}: ${SUITE_EN[result.status]} in ${spent(result, 'reused from')}`,
  took: (result) => (result.status === 'skipped' ? SUITE_EN.skipped : spent(result, 'reused from')),
  suiteStatus: (status) => SUITE_EN[status],
  waiting: 'waiting',
  openSuite: (suite, state) => `Open the output of ${suite} (${state})`,
  openOutput: 'Open the output',
  askedBy: (agent, chat) =>
    `asked by ${agent === undefined ? 'a chat' : `the agent ${agent}`} (conversation ${chat})`,
  byYou: 'asked by you',
  queueLine: (queue) =>
    counted(queue, 'running|running|queued|queued|suite left|suites left|failure|failures'),
  you: 'you',
};

const PT: Wording = {
  space: 'Espaço',
  newProject: 'Novo projeto',
  newChatIn: (name) => `Novo chat em ${name}`,
  personal: 'Pessoal',
  personalDetail: '~/.verbo-ade',
  openProject: 'Abrir projeto',
  closeProject: (name) => `Fechar ${name}`,
  noPerson: 'sem user.name no git',
  projectsFailed: 'Não deu para ler os projetos.',
  howYouRun: 'Como você roda',
  projectDefault: 'Padrão do projeto',
  yours: 'O seu',
  change: 'Trocar',
  useThis: 'Usar este runtime',
  backToDefault: 'Voltar ao padrão',
  noAccountFor: (provider) =>
    `Nenhuma conta do ${PROVIDERS[provider]} conectada aqui: escolha outro provedor abaixo ou conecte uma.`,
  whoYouAre: (person) => `Fica em .verbo/people/${person}.yaml, versionado com o projeto.`,
  noPersonHint:
    'O git não diz quem você é aqui: configure o git config user.name para escolher o seu.',
  projectSettings: 'Configurações do projeto',
  yourSettingsHint:
    'Qual conta cada agente deste projeto usa para você, quando você tem mais de uma do provedor dele.',
  account: 'Conta',
  pending: 'Pendente: escolha a conta',
  pendingHint: (provider) =>
    `Você tem mais de uma conta do ${PROVIDERS[provider]}: o agente só roda depois que você escolher uma.`,
  pendingWhere:
    'Escolha em Configurações do projeto: clique com o botão direito no projeto, na barra.',
  onlyAccount: (label) => `${label}, a única conta deste provedor`,
  noAccount: (provider) => `Nenhuma conta do ${PROVIDERS[provider]} conectada aqui.`,
  connect: 'Conectar uma conta',
  noAgents: 'Este projeto ainda não tem agentes.',
  base: 'Branch base',
  baseHint: 'De onde os sandboxes novos saem. Fica no .verbo/verbo.yaml, para o time todo.',
  branchesFailed: 'Não deu para ler as branches.',
  sandboxes: 'Sandboxes',
  worktrees: 'Worktrees',
  startSandbox: (branch) => `Iniciar um sandbox em ${branch}`,
  noSandboxes: 'Nenhum sandbox ainda.',
  newSandbox: 'Novo sandbox',
  usage: (cpu, memory, total) =>
    `CPU ${cpuOf(cpu, 'pt-BR')} da máquina · memória ${memoryOf(memory, 'pt-BR')} de ${memoryOf(total, 'pt-BR')}`,
  usageTitle: 'Consumo',
  cpuName: 'CPU',
  memoryName: 'Memória',
  cpuShare: (cpu) => `${cpuOf(cpu, 'pt-BR')} da máquina`,
  memoryShare: (memory, total) => `${memoryOf(memory, 'pt-BR')} de ${memoryOf(total, 'pt-BR')}`,
  upCount: (up) => `${String(up)} no ar`,
  chooseContainer: (name) => `Subir ${name} na próxima vez`,
  neededContainer: 'dependência',
  stopContainer: (name) => `Parar ${name}`,
  containerUp: 'no ar',
  containerDown: 'parado',
  limit: 'No ar ao mesmo tempo',
  noLimit: 'Sem limite',
  limitHint: 'Nesta máquina. Os que passarem do limite esperam na fila e sobem sozinhos.',
  openSandbox: (name) => `Abrir ${name}`,
  sandboxesLine: (up, moving) => counts([up, moving], ['no ar', 'mudando']),
  status: (status) => STATUS_PT[status],
  runFolder: 'Pasta',
  runHint:
    'A aplicação sobe nesta pasta, na branch em que ela está: sem cópia nem branch nova. Portas e containers só dela a separam das outras execuções.',
  createSandbox: 'Subir aqui',
  creating: 'Subindo…',
  start: 'Subir',
  stop: 'Parar',
  removeSandbox: 'Apagar sandbox',
  folder: 'Pasta',
  ports: 'Portas',
  portName,
  openPort: (port) => `Abrir a porta ${String(port)} no navegador`,
  openServicePort: (port, target) =>
    `Abrir a porta ${String(port)} (a ${target} do serviço) no navegador`,
  openTerminal: 'Terminal',
  dock: 'Ambiente',
  hideDock: 'Recolher o ambiente',
  showDock: 'Mostrar o ambiente',
  contextWindow: 'Janela de contexto',
  contextParts: {
    system: 'Sistema',
    mcp: 'MCP',
    agents: 'Agentes',
    memory: 'Memória',
    skills: 'Skills',
    messages: 'Mensagens',
    buffer: 'Reserva de compactação',
    free: 'Livre',
  },
  contextUsed: (used, limit, share) =>
    limit === undefined ? used : `${used} / ${limit} · ${String(share)}%`,
  contextPending: 'Sem leitura ainda: ela chega quando o turno dele terminar.',
  contextTotalOnly: 'Só o total: esta leitura não veio dividida em partes (o Codex só dá o total).',
  contextLive: 'Durante o turno: o total da última resposta; as partes chegam quando ele terminar.',
  address: 'Endereço',
  branch: 'Branch',
  detached: (from) => `solta em ${from}`,
  output: 'Saída',
  noOutput: 'Nada ainda.',
  sandboxGone: 'Este sandbox não existe mais.',
  recipe: 'Como a aplicação sobe',
  recipeHint:
    'A receita em .verbo/sandbox.yaml, versionada com o projeto. Cada sandbox recebe portas só dele nas variáveis de porta.',
  recipeSuggested:
    'O projeto ainda não tem receita: esta foi mapeada do repositório. Ajuste e grave.',
  saveRecipe: 'Gravar receita',
  recipeSaved: 'Receita gravada.',
  needsRecipe: 'Escreva a receita abaixo para subir.',
  tests: 'Testes',
  metrics: {
    title: 'Métricas do projeto',
    of: (project) => `Métricas de ${project}`,
    empty: 'Este projeto ainda não tem tarefas concluídas registradas.',
    tasks: 'Tarefas',
    acceptance: 'Aceitação',
    median: 'Duração mediana',
    perDay: 'Tarefas por dia',
    taskCount: (count, formatted) => `${formatted} ${count === 1 ? 'tarefa' : 'tarefas'}`,
    interactionsPerPull: 'Interações humanas por PR',
    messages: 'Mensagens',
    answers: 'Respostas',
    noInteractions: 'Ainda não há PR aberto por agente com as interações medidas.',
    pullsPerWeek: 'PRs abertos, mergeados e fechados por semana',
    openedPulls: 'Abertos',
    mergedPulls: 'Mergeados',
    closedPulls: 'Fechados sem merge',
    weekOf: (day) => `Semana de ${day}`,
    executionCount: (count, formatted) => `${formatted} ${count === 1 ? 'execução' : 'execuções'}`,
    round: (index, when, took) => `Execução ${index} · ${when} · ${took}`,
    byAgent: 'Tokens por agente',
    input: 'Entrada',
    output: 'Saída',
    cacheRead: 'Leitura de cache',
    cacheWrite: 'Escrita de cache',
    tokens: (count) => `${count} tokens`,
    calls: (count, formatted) => `${formatted} ${count === 1 ? 'chamada' : 'chamadas'}`,
    failures: (count, formatted) => `${formatted} ${count === 1 ? 'falha' : 'falhas'}`,
    measured: (measured, total) => `${measured} de ${total} turnos medidos`,
    history: 'Histórico',
    iteration: 'iteração',
    more: 'Mostrar mais execuções',
    running: 'Em andamento',
    evalRounds: (total, failed) => `${total} rodadas de evals · ${failed} com falha`,
    callStatus: { succeeded: 'Concluída', failed: 'Falhou', interrupted: 'Interrompida' },
    verdicts: {
      'no-pr': 'Sem PR',
      open: 'Aberto',
      closed: 'Fechado',
      observing: 'Mergeado · em observação',
      'needs-review': 'Requer revisão',
      accepted: 'Aceito',
      reverted: 'Revertido',
      fixed: 'Corrigido após merge',
    },
    pullRequests: 'Pull requests',
    openPull: (number) => `Abrir pull request #${number}`,
    openedByAgent: 'Aberto pelo agente',
    existingPull: 'PR que já existia',
    interactions: 'Interações humanas até abrir',
    interactionsDetail: ({ messages, answers }) =>
      `${String(messages + answers)} · ${String(messages)} ${messages === 1 ? 'mensagem' : 'mensagens'}, ${String(answers)} ${answers === 1 ? 'resposta' : 'respostas'}`,
    unmeasured: 'sem medição',
    events: {
      closed: 'Fechado',
      reopened: 'Reaberto',
      merged: 'Mergeado',
      reverted: 'Revertido',
      fixed: 'Corrigido',
      'suspected-fix': 'Possível correção',
      observed: 'Conferido',
    },
    observingUntil: (date) => `Em observação até ${date}`,
    openHint: 'Clique para abrir',
    details: {
      loading: 'Lendo o pull request…',
      draft: 'Rascunho',
      by: (author) => `por ${author}`,
      files: (count, formatted) => `${formatted} ${count === 1 ? 'arquivo' : 'arquivos'}`,
      commits: (count, formatted) => `${formatted} ${count === 1 ? 'commit' : 'commits'}`,
      added: (lines) => `${lines} linhas adicionadas`,
      removed: (lines) => `${lines} linhas removidas`,
      checks: 'Checks',
      checksDetail: ({ passed, failed, pending }) =>
        [
          `${String(passed)} ${passed === 1 ? 'passou' : 'passaram'}`,
          failed > 0 ? `${String(failed)} ${failed === 1 ? 'falhou' : 'falharam'}` : '',
          pending > 0 ? `${String(pending)} rodando` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      noChecks: 'nenhum',
      review: 'Revisão',
      reviews: {
        approved: 'Aprovado',
        'changes-requested': 'Mudanças pedidas',
        commented: 'Comentado',
        none: 'Sem revisão',
      },
      comments: 'Comentários',
    },
  },
  loading: 'Carregando…',
  testsDetail: (parallel) => `Até ${String(parallel)} ao mesmo tempo, cada um numa cópia só dele`,
  noTests: 'O projeto ainda não diz quais são os testes: escreva `tests` na receita abaixo.',
  runTests: 'Rodar todas',
  runFrom: (place) => `O código de ${place}, como está agora.`,
  cancelRun: 'Cancelar',
  noRuns: 'Nenhuma execução ainda.',
  testsFailed: (why) =>
    `Não deu para ler os testes (se o app acabou de ser atualizado, reinicie-o): ${why}`,
  moreRuns: (shown, total) => `Mostrar mais (${String(shown)} de ${String(total)})`,
  runStatus: (status) => RUN_PT[status],
  runLine: (run) => `${run.branch ?? 'solta'} · ${statePt(run)}`,
  runState: (run) =>
    `${RUN_PT[run.status]}${run.status === 'queued' ? ` (${String(run.ahead)} na frente)` : ''}`,
  suiteCount: (count) => (count === 1 ? '1 item' : `${String(count)} itens`),
  suiteLine: (result) =>
    `${result.suite}: ${SUITE_PT[result.status]} em ${spent(result, 'veio de')}`,
  took: (result) => (result.status === 'skipped' ? SUITE_PT.skipped : spent(result, 'veio de')),
  suiteStatus: (status) => SUITE_PT[status],
  waiting: 'esperando',
  openSuite: (suite, state) => `Abrir a saída de ${suite} (${state})`,
  openOutput: 'Abrir a saída',
  askedBy: (agent, chat) =>
    `pedida ${agent === undefined ? 'por um chat' : `pelo agente ${agent}`} (conversa ${chat})`,
  byYou: 'pedida por você',
  queueLine: (queue) =>
    counted(queue, 'rodando|rodando|na fila|na fila|bateria falta|baterias faltam|falha|falhas'),
  you: 'você',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos projetos, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
