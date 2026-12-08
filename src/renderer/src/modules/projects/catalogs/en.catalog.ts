import type { ContextPart } from '../../../../../shared/schemas/chat.schema';
import type { SandboxStatus } from '../../../../../shared/schemas/sandbox.schema';
import type {
  PullDetails,
  PullEvent,
  PullVerdict,
} from '../../../../../shared/schemas/metrics.schema';
import { enCatalog as texts } from '../../language/catalogs/en.catalog';

/** Os textos das métricas de um projeto. */
export interface MetricsWording {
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
  /** A marca de uma revisão (um agente revisando um PR que outro abriu). */
  readonly review: string;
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
  /** As interações até abrir: o total e as mensagens e as respostas (já contadas pelas frases abaixo). */
  readonly interactionsDetail: (total: string, messages: string, answers: string) => string;
  readonly messageCount: (count: number, formatted: string) => string;
  readonly answerCount: (count: number, formatted: string) => string;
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
    /** Os checks que passaram, os que falharam e os que ainda rodam. */
    readonly passedChecks: (count: number, formatted: string) => string;
    readonly failedChecks: (count: number, formatted: string) => string;
    readonly pendingChecks: (count: number, formatted: string) => string;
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
  readonly newChatIn: (name: string) => string;
  /** O primeiro botão do topo da barra lateral: começa uma conversa no lugar escolhido. */
  readonly newChat: string;
  /** O botão embaixo dele, que abre a busca das conversas por cima do app. */
  readonly search: string;
  /** A busca das conversas: o nome dela e o que o campo sugere. */
  readonly searchChats: string;
  /** O terceiro botão, num contexto: junta outra pasta a ele (uma seção nova na barra). */
  readonly newFolder: string;
  /** O seletor da barra de título: o contexto (ou a pasta pessoal) que a barra lateral mostra. */
  readonly place: string;
  /** A pasta de configuração do usuário, fora de qualquer projeto. */
  readonly personal: string;
  readonly personalDetail: string;
  /** Abre uma pasta como um contexto novo (no seletor e, na pasta pessoal, no terceiro botão). */
  readonly newContext: string;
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
  readonly noAccountFor: (harness: string) => string;
  readonly whoYouAre: (person: string) => string;
  readonly noPersonHint: string;
  /** As configurações do projeto: a branch base e com que conta cada agente roda para a pessoa. */
  readonly projectSettings: string;
  readonly yourSettingsHint: string;
  readonly account: string;
  /** O agente roda num provedor em que a pessoa tem mais de uma conta e não escolheu nenhuma. */
  readonly pending: string;
  readonly pendingHint: (harness: string) => string;
  /** Onde a pessoa escolhe a conta do agente pendente. */
  readonly pendingWhere: string;
  /** A única conta do provedor: não há o que escolher. */
  readonly onlyAccount: (label: string) => string;
  readonly noAccount: (harness: string) => string;
  readonly connect: string;
  readonly noAgents: string;
  /** A branch de onde os sandboxes saem quando não se diz outra. */
  readonly base: string;
  readonly baseHint: string;
  /** As outras pastas do contexto, nas configurações do projeto. */
  readonly contextFolders: string;
  readonly contextFoldersHint: string;
  /** Uma pasta do contexto que ainda não foi indicada nesta máquina. */
  readonly notHere: string;
  readonly locate: string;
  readonly attachFolder: string;
  readonly detachFolder: (name: string) => string;
  /** O botão que faz de uma pasta o repositório principal do contexto. */
  readonly promoteFolder: string;
  /** O que muda ao trocar o principal, na confirmação da linha da pasta. */
  readonly promoteHint: (name: string) => string;
  readonly cancel: string;
  /** O que acontece ao tirar uma pasta do contexto, na confirmação da linha dela. */
  readonly detachHint: (name: string) => string;
  /** O botão que confirma tirar a pasta do contexto. */
  readonly detach: string;
  /** Num repositório que virou pasta de outro contexto: de qual. */
  readonly memberOf: (name: string) => string;
  readonly openPrimary: string;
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
  readonly usage: (cpu: string, memory: string, total: string) => string;
  /** O título do consumo (a linha na janela do sandbox, a dica das barras). */
  readonly usageTitle: string;
  /** O nome da CPU, na legenda da dica. */
  readonly cpuName: string;
  /** O nome da memória, na legenda da dica. */
  readonly memoryName: string;
  /** A CPU gasta, em % da máquina inteira (todos os núcleos). */
  readonly cpuShare: (cpu: string) => string;
  /** A memória gasta e a da máquina. */
  readonly memoryShare: (memory: string, total: string) => string;
  /** Quantos sandboxes do projeto estão no ar. */
  readonly upCount: (up: string) => string;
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
  /** As partes da linha dos sandboxes de um projeto: quantos estão no ar e quantos sobem, esperam ou param. */
  readonly sandboxCounts: {
    readonly up: (count: string) => string;
    readonly moving: (count: string) => string;
  };
  readonly statuses: Readonly<Record<SandboxStatus, string>>;
  /** Os pontos da saúde de um sandbox: as portas conferidas e o sandbox com uma sem responder. */
  readonly health: {
    /** O ponto de uma porta conferida que responde, e o de uma que não. */
    readonly answers: string;
    readonly silent: string;
    /** O ponto do sandbox no ar com uma porta conferida sem responder. */
    readonly unhealthy: string;
  };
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
  readonly openPort: (port: string) => string;
  /** Abrir a porta de um serviço dos composes, com a porta dele dentro do container. */
  readonly openServicePort: (port: string, target: string) => string;
  /** O endereço de uma porta nesta máquina. */
  readonly localhost: (port: string) => string;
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
  /** Quanto da janela está em uso: os tokens, a janela e a porcentagem (já formatados). */
  readonly contextUsed: (used: string, limit: string, share: string) => string;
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
  readonly noTests: string;
  readonly cancelRun: string;
  readonly noRuns: string;
  /** A tela dos testes: de onde vem o código, os filtros, a lista das execuções e o detalhe de uma. */
  readonly board: {
    /** O seletor de onde o código sai, para quem não o vê. */
    readonly codeToTest: string;
    /** O botão de rodar todas as baterias. */
    readonly run: string;
    /** Um sandbox como lugar de onde o código sai. */
    readonly sandbox: (name: string) => string;
    /** O lugar de quem pede, quando é a raiz do projeto. */
    readonly project: string;
    readonly filters: {
      readonly all: string;
      readonly live: string;
      readonly failed: string;
      readonly mine: string;
      readonly agents: string;
    };
    readonly runs: string;
    /** Os campos de cada linha da lista, no cabeçalho dela. */
    readonly fields: {
      readonly state: string;
      readonly who: string;
      readonly code: string;
      readonly when: string;
    };
    /** Nenhuma execução no filtro escolhido. */
    readonly none: string;
    /** A execução aberta numa janela não está mais entre as gravadas. */
    readonly gone: string;
    readonly you: string;
    /** Quem pediu, quando foi um chat sem agente. */
    readonly aChat: string;
    readonly rerun: string;
    readonly rerunFailed: string;
    readonly outputOf: string;
    readonly whole: string;
    readonly took: (time: string) => string;
    /** O que a barra das baterias mostra, para quem não a vê. */
    readonly timeline: string;
    /** O que cada cor de uma bateria quer dizer. */
    readonly legend: {
      readonly passed: string;
      readonly reused: string;
      readonly failed: string;
      readonly running: string;
      readonly waiting: string;
      readonly skipped: string;
    };
  };
  readonly testsFailed: (why: string) => string;
  readonly moreRuns: (shown: string, total: string) => string;
  /** As partes da linha de uma execução: sem branch, quantas estão na frente e a vaga. */
  readonly detachedRun: string;
  readonly ahead: (count: string) => string;
  readonly slot: (slot: string) => string;
  /** Quantos itens a execução tem. */
  readonly suiteCount: (count: number) => string;
  /** A linha de uma bateria: o nome, como terminou e quanto levou (já escritos). */
  readonly suiteLine: (suite: string, status: string, took: string) => string;
  /** De qual execução veio uma bateria do cache. */
  readonly reusedFrom: (run: string) => string;
  /** Como uma bateria terminou, além de passar e falhar (os estados comuns). */
  readonly suiteStatuses: Readonly<Record<'timeout' | 'skipped', string>>;
  /** Abrir a saída na parte de uma bateria, dizendo como ela está. */
  readonly openSuite: (suite: string, state: string) => string;
  readonly openOutput: string;
  /** Quem pediu a execução: o agente e a conversa dele, ou só a conversa. */
  readonly askedByAgent: (agent: string, chat: string) => string;
  readonly askedByChat: (chat: string) => string;
  readonly byYou: string;
  /** As partes da linha da fila de testes: quantas rodam, quantas esperam, as baterias que faltam e as falhas. */
  readonly queue: {
    readonly running: (count: string) => string;
    readonly queued: (count: string) => string;
    readonly left: (count: number, formatted: string) => string;
    readonly failures: (count: number, formatted: string) => string;
  };
  /** Quem pediu quando foi a pessoa. */
  readonly you: string;
}

export const enCatalog: Wording = {
  space: 'Space',
  newChatIn: (name) => `New chat in ${name}`,
  newChat: 'New conversation',
  search: 'Search',
  searchChats: 'Search conversations',
  newFolder: 'New folder',
  place: 'Context',
  personal: 'Personal',
  personalDetail: '~/.verbo-ade',
  newContext: 'New context',
  closeProject: (name) => `Close ${name}`,
  noPerson: 'no git user.name',
  projectsFailed: 'Could not read the projects.',
  howYouRun: 'How you run it',
  projectDefault: 'Project default',
  yours: 'Yours',
  change: 'Change',
  useThis: 'Use this runtime',
  backToDefault: 'Back to the default',
  noAccountFor: (harness) =>
    `No ${harness} account is connected here: pick another provider below or connect one.`,
  whoYouAre: (person) => `Saved in .verbo/people/${person}.yaml, versioned with the project.`,
  noPersonHint: 'Git does not say who you are here: set git config user.name to choose your own.',
  projectSettings: 'Project settings',
  yourSettingsHint:
    'Which account each agent of this project uses for you, when you have more than one of its provider.',
  account: 'Account',
  pending: 'Pending: choose the account',
  pendingHint: (harness) =>
    `You have more than one ${harness} account: the agent only runs once you choose one.`,
  pendingWhere: 'Choose it in Project settings: right-click the project in the sidebar.',
  onlyAccount: (label) => `${label}, the only account of this provider`,
  noAccount: (harness) => `No ${harness} account is connected here.`,
  connect: 'Connect an account',
  noAgents: 'This project has no agents yet.',
  base: 'Base branch',
  baseHint: 'Where new sandboxes start from. Saved in .verbo/verbo.yaml, for the whole team.',
  contextFolders: 'Context folders',
  contextFoldersHint:
    'Other repositories this project groups. Its agents read and edit them too; the list lives in the verbo.yaml of this repository, for the whole team.',
  notHere: 'Not found on this machine',
  locate: 'Point to it',
  attachFolder: 'Add folder',
  detachFolder: (name) => `Remove ${name} from the context`,
  promoteFolder: 'Make primary',
  promoteHint: (name) =>
    `The agents, rooms, triggers and people move to ${name}, which becomes the primary repository of the context. The triggers arrive turned off for everyone: each person turns back on the ones they want. Both repositories are left with changes to commit.`,
  cancel: 'Cancel',
  detachHint: (name) =>
    `${name} leaves the folder list of the context (for everyone, once committed). Its files and chats stay where they are.`,
  detach: 'Remove',
  memberOf: (name) =>
    `This repository is a folder of the ${name} context: the agents, rooms and the folder list live there.`,
  openPrimary: 'Open the primary',
  branchesFailed: 'Could not read the branches.',
  sandboxes: 'Sandboxes',
  worktrees: 'Worktrees',
  startSandbox: (branch) => `Start a sandbox on ${branch}`,
  noSandboxes: 'No sandboxes yet.',
  newSandbox: 'New sandbox',
  usage: (cpu, memory, total) => `CPU ${cpu} of the machine · memory ${memory} of ${total}`,
  usageTitle: 'Usage',
  cpuName: 'CPU',
  memoryName: 'Memory',
  cpuShare: (cpu) => `${cpu} of the machine`,
  memoryShare: (memory, total) => `${memory} of ${total}`,
  upCount: (up) => `${up} running`,
  chooseContainer: (name) => `Start ${name} next time`,
  neededContainer: 'dependency',
  stopContainer: (name) => `Stop ${name}`,
  containerUp: 'running',
  containerDown: 'stopped',
  limit: 'Running at once',
  noLimit: 'No limit',
  limitHint: 'On this machine. The ones past the limit wait in line and start on their own.',
  openSandbox: (name) => `Open ${name}`,
  sandboxCounts: { up: (count) => `${count} up`, moving: (count) => `${count} changing` },
  statuses: {
    stopped: 'stopped',
    queued: texts.states.queued,
    preparing: 'preparing',
    starting: 'starting',
    running: texts.states.running,
    stopping: 'stopping',
    failed: texts.states.failed,
  },
  health: {
    answers: 'answering',
    silent: 'not answering',
    unhealthy: 'running, a service is not answering',
  },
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
  openPort: (port) => `Open port ${port} in the browser`,
  openServicePort: (port, target) => `Open port ${port} (the service's ${target}) in the browser`,
  localhost: (port) => `localhost:${port}`,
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
  contextUsed: (used, limit, share) => `${used} / ${limit} · ${share}%`,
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
    review: 'review',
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
    interactionsDetail: (total, messages, answers) => `${total} · ${messages}, ${answers}`,
    messageCount: (count, formatted) => `${formatted} ${count === 1 ? 'message' : 'messages'}`,
    answerCount: (count, formatted) => `${formatted} ${count === 1 ? 'answer' : 'answers'}`,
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
      passedChecks: (_count, formatted) => `${formatted} ${texts.states.passed}`,
      failedChecks: (_count, formatted) => `${formatted} ${texts.states.failed}`,
      pendingChecks: (_count, formatted) => `${formatted} ${texts.states.running}`,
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
  noTests: 'The project does not say what its tests are yet: write `tests` in the recipe below.',
  cancelRun: 'Cancel',
  noRuns: 'No runs yet.',
  board: {
    codeToTest: 'Code to test',
    run: 'Run the tests',
    sandbox: (name) => `sandbox ${name}`,
    project: 'the project',
    filters: { all: 'All', live: 'Going', failed: 'Failed', mine: 'Mine', agents: 'By agents' },
    runs: 'Runs',
    fields: { state: 'State', who: 'Asked by', code: 'Code', when: 'When' },
    none: 'No run in this filter.',
    gone: 'This run is no longer recorded.',
    you: 'You',
    aChat: 'A conversation',
    rerun: 'Run again',
    rerunFailed: 'Run the failed ones',
    outputOf: 'Output of',
    whole: 'Whole output',
    took: (time) => `took ${time}`,
    timeline: 'How long each suite took',
    legend: {
      passed: 'passed',
      reused: 'from cache',
      failed: 'failed',
      running: 'running',
      waiting: 'waiting',
      skipped: 'did not run',
    },
  },
  testsFailed: (why) => `Could not read the tests (restart the app if it was just updated): ${why}`,
  moreRuns: (shown, total) => `Show more (${shown} of ${total})`,
  detachedRun: 'detached',
  ahead: (count) => `(${count} ahead)`,
  slot: (slot) => `slot ${slot}`,
  suiteCount: (count) => (count === 1 ? '1 item' : `${String(count)} items`),
  suiteLine: (suite, status, took) => `${suite}: ${status} in ${took}`,
  reusedFrom: (run) => `reused from ${run}`,
  suiteStatuses: { timeout: 'timed out', skipped: 'skipped' },
  openSuite: (suite, state) => `Open the output of ${suite} (${state})`,
  openOutput: 'Open the output',
  askedByAgent: (agent, chat) => `asked by the agent ${agent} (conversation ${chat})`,
  askedByChat: (chat) => `asked by a chat (conversation ${chat})`,
  byYou: 'asked by you',
  queue: {
    running: (count) => `${count} ${texts.states.running}`,
    queued: (count) => `${count} ${texts.states.queued}`,
    left: (count, formatted) => `${formatted} ${count === 1 ? 'suite left' : 'suites left'}`,
    failures: (count, formatted) => `${formatted} ${count === 1 ? 'failure' : 'failures'}`,
  },
  you: 'you',
};
