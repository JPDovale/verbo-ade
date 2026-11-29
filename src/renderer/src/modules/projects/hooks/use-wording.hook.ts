import type { Provider } from '../../../../../shared/schemas/connection.schema';
import type { SandboxStatus, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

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
  readonly openSandbox: (name: string) => string;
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
  readonly openTerminal: string;
  readonly address: string;
  /** A seção lateral de um chat: o sandbox em que ele trabalha e os testes. */
  readonly dock: string;
  readonly hideDock: string;
  readonly showDock: string;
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
  /** Quanto uma bateria levou (a pulada diz que foi pulada). */
  readonly took: (result: TestRun['results'][number]) => string;
  readonly suiteStatus: (status: TestRun['results'][number]['status']) => string;
  readonly waiting: string;
  /** Abrir a saída na parte de uma bateria, dizendo como ela está. */
  readonly openSuite: (suite: string, state: string) => string;
  readonly openOutput: string;
  /** Quem pediu a execução: o agente (quando se sabe) e a conversa dele. */
  readonly askedBy: (agent: string | undefined, chat: string) => string;
  readonly byYou: string;
}

const PROVIDERS: Readonly<Record<Provider, string>> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
};

const STATUS_EN: Readonly<Record<SandboxStatus, string>> = {
  stopped: 'stopped',
  preparing: 'preparing',
  starting: 'starting',
  running: 'running',
  stopping: 'stopping',
  failed: 'failed',
};

const STATUS_PT: Readonly<Record<SandboxStatus, string>> = {
  stopped: 'parado',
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
  openSandbox: (name) => `Open ${name}`,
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
  openTerminal: 'Terminal',
  dock: 'Environment',
  hideDock: 'Hide environment',
  showDock: 'Show environment',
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
    `${result.suite}: ${SUITE_EN[result.status]} in ${duration(result.seconds)}`,
  took: (result) => (result.status === 'skipped' ? SUITE_EN.skipped : duration(result.seconds)),
  suiteStatus: (status) => SUITE_EN[status],
  waiting: 'waiting',
  openSuite: (suite, state) => `Open the output of ${suite} (${state})`,
  openOutput: 'Open the output',
  askedBy: (agent, chat) =>
    `asked by ${agent === undefined ? 'a chat' : `the agent ${agent}`} (conversation ${chat})`,
  byYou: 'asked by you',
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
  openSandbox: (name) => `Abrir ${name}`,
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
  openTerminal: 'Terminal',
  dock: 'Ambiente',
  hideDock: 'Recolher o ambiente',
  showDock: 'Mostrar o ambiente',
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
    `${result.suite}: ${SUITE_PT[result.status]} em ${duration(result.seconds)}`,
  took: (result) => (result.status === 'skipped' ? SUITE_PT.skipped : duration(result.seconds)),
  suiteStatus: (status) => SUITE_PT[status],
  waiting: 'esperando',
  openSuite: (suite, state) => `Abrir a saída de ${suite} (${state})`,
  openOutput: 'Abrir a saída',
  askedBy: (agent, chat) =>
    `pedida ${agent === undefined ? 'por um chat' : `pelo agente ${agent}`} (conversa ${chat})`,
  byYou: 'pedida por você',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos projetos, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
