/** Os textos da galeria, do acesso de um agente aos servidores MCP e dos evals dele. */
export interface Wording {
  /** A janela com os agentes e as salas de um lugar. */
  readonly gallery: string;
  /** O botão da galeria no cabeçalho de um grupo da barra. */
  readonly galleryOf: (name: string) => string;
  /** O botão dos testes no cabeçalho de um projeto. */
  readonly testsOf: (name: string) => string;
  /** O título do que anda no projeto escolhido, nos detalhes da máquina em foco. */
  readonly inThisProject: string;
  readonly noAgentsYet: string;
  readonly noRoomsYet: string;
  readonly mcp: string;
  readonly noMcp: string;
  readonly allTools: string;
  /** Quantas ferramentas de quantas o agente pode usar. */
  readonly someTools: (count: number) => string;
  readonly loadingTools: string;
  readonly toolsFailed: string;
  readonly evals: string;
  readonly cancel: string;
  /** Quantas rodadas de trabalho o agente tem para os evals passarem. */
  readonly attempts: (count: number) => string;
  /** O título do seletor das rodadas, ao lado do número. */
  readonly rounds: string;
  /** O que uma bateria de testes faz, aberta na lista. */
  readonly suiteHint: (suite: string) => string;
  readonly fewerAttempts: string;
  readonly moreAttempts: string;
  readonly evalName: string;
  /** O que o eval novo roda: um script ou uma bateria dos testes. */
  readonly evalKind: string;
  readonly script: string;
  readonly suite: string;
  readonly suiteId: string;
  readonly scriptText: string;
  readonly addEval: string;
  readonly removeEval: (name: string) => string;
  /** A edição de um agente: o nome, o que ele faz numa linha (e onde ela aparece), a busca de ícone. */
  readonly name: string;
  readonly description: string;
  readonly iconSearch: string;
  /** O rosto, que se pressiona para trocar o ícone e a cor. */
  readonly changeLook: string;
  readonly lookDone: string;
  /** Há mudanças que ainda não foram gravadas. */
  readonly unsaved: string;
  readonly discard: string;
  readonly save: string;
  /** O que foi gravado e onde. */
  readonly saved: string;
  /** As duas telas da edição: o prompt e o resto (quem ele é, ferramentas, servidores, evals, gatilhos). */
  readonly views: Readonly<Record<'prompt' | 'settings', string>>;
  readonly viewsLabel: string;
  /** O botão da execução: com que conta o agente roda para a pessoa, nesta máquina. */
  readonly execution: string;
  readonly executionHint: string;
  readonly chooseAccount: string;
  readonly noAccount: string;
  /** O nome curto de cada regra de uma ferramenta, lado a lado na escolha. */
  readonly rulesShort: Readonly<Record<'ask' | 'allow' | 'deny', string>>;
  /** Abre as ferramentas de um servidor liberado, para marcar quais ele usa. */
  readonly chooseTools: string;
  /** Abre o formulário de um eval novo. */
  readonly newEval: string;
  /** A opção de o agente pedir aprovações à pessoa também como tarefa delegada num projeto. */
  readonly approval: string;
  readonly approvalLabel: string;
  readonly approvalHint: string;
  /** O nome de uma aba pelo que ela mostra, quando o que ela mostra não tem nome próprio. */
  readonly tabNames: Readonly<
    Record<
      | 'chat'
      | 'sandbox'
      | 'new-sandbox'
      | 'tests'
      | 'test-run'
      | 'commands'
      | 'mine'
      | 'browser'
      | 'automations',
      string
    >
  >;
}

export const enCatalog: Wording = {
  gallery: 'Agents and rooms',
  galleryOf: (name) => `Agents and rooms of ${name}`,
  testsOf: (name) => `Tests of ${name}`,
  inThisProject: 'In this project',
  noAgentsYet: 'No agents yet.',
  noRoomsYet: 'No rooms yet.',
  mcp: 'MCP servers',
  noMcp: 'The accounts of this provider have no MCP server. Add them in Settings → Connections.',
  allTools: 'All tools',
  someTools: (count) => (count === 1 ? '1 tool' : `${String(count)} tools`),
  loadingTools: 'Listing the tools…',
  toolsFailed: 'Could not list the tools of this server.',
  evals: 'Evals',
  cancel: 'Cancel',
  attempts: (count) =>
    count === 1 ? 'Up to 1 round to pass' : `Up to ${String(count)} rounds to pass`,
  rounds: 'Rounds to pass',
  suiteHint: (suite) =>
    `Runs the ${suite} suite of the project in the test queue, with the code of the folder as it is.`,
  fewerAttempts: 'Fewer rounds',
  moreAttempts: 'More rounds',
  evalName: 'Name',
  evalKind: 'What it runs',
  script: 'Script',
  suite: 'Test suite',
  suiteId: 'Suite id (from .verbo/sandbox.yaml)',
  scriptText: 'Script (runs by its shebang, or by sh)',
  addEval: 'Add eval',
  removeEval: (name) => `Remove ${name}`,
  name: 'Name',
  description: 'Description',
  iconSearch: 'Search the Lucide icons',
  changeLook: 'Change icon and colour',
  lookDone: 'Done',
  unsaved: 'Unsaved changes',
  discard: 'Discard',
  save: 'Save',
  saved: 'Saved in the folder of the agent.',
  views: { prompt: 'Prompt', settings: 'Settings' },
  viewsLabel: 'Editing',
  execution: 'Run account',
  executionHint: 'Only for you, on this machine',
  chooseAccount: 'Choose account',
  noAccount: 'No account',
  rulesShort: { ask: 'Mode', allow: 'Allowed', deny: 'Blocked' },
  chooseTools: 'Choose the tools',
  newEval: 'New eval',
  approval: 'Approval from the person',
  approvalLabel: 'Ask for approval also as a delegated task',
  approvalHint:
    'In a delegated task, the agent asks the person to approve items from an eval. Subagents never ask.',
  tabNames: {
    chat: 'Chat',
    sandbox: 'Sandbox',
    'new-sandbox': 'New sandbox',
    tests: 'Tests',
    'test-run': 'Test run',
    commands: 'Command queue',
    mine: 'My settings',
    browser: 'Browser',
    automations: 'Automations',
  },
};
