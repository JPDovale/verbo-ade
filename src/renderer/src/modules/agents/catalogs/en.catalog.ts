/** Os textos da galeria, do acesso de um agente aos servidores MCP e dos evals dele. */
export interface Wording {
  /** A janela com os agentes e as salas de um lugar. */
  readonly gallery: string;
  /** O botão da galeria no cabeçalho de um grupo da barra. */
  readonly galleryOf: (name: string) => string;
  /** O botão dos testes no cabeçalho de um projeto. */
  readonly testsOf: (name: string) => string;
  readonly noAgentsYet: string;
  readonly noRoomsYet: string;
  readonly mcp: string;
  readonly mcpHint: string;
  readonly noMcp: string;
  readonly allTools: string;
  /** Quantas ferramentas de quantas o agente pode usar. */
  readonly someTools: (count: number) => string;
  readonly loadingTools: string;
  readonly toolsFailed: string;
  readonly evals: string;
  readonly evalsHint: string;
  readonly noEvals: string;
  /** Quantas rodadas de trabalho o agente tem para os evals passarem. */
  readonly attempts: (count: number) => string;
  readonly fewerAttempts: string;
  readonly moreAttempts: string;
  readonly evalName: string;
  readonly script: string;
  readonly suite: string;
  readonly suiteId: string;
  readonly scriptText: string;
  readonly addEval: string;
  readonly removeEval: (name: string) => string;
  /** A edição de um agente: o que ele faz numa linha, e a dica de onde ela aparece. */
  readonly description: string;
  readonly descriptionHint: string;
  /** O rosto, que se pressiona para trocar o ícone e a cor. */
  readonly changeLook: string;
  readonly lookDone: string;
  /** Há mudanças que ainda não foram gravadas. */
  readonly unsaved: string;
  readonly discard: string;
  readonly save: string;
  /** O que foi gravado e onde. */
  readonly saved: string;
  /** Ler o prompt formatado, ou editar o texto dele. */
  readonly promptMode: string;
  readonly read: string;
  readonly edit: string;
  /** Quantas linhas o prompt tem, e que é Markdown. */
  readonly promptLines: (count: number) => string;
  /** A prévia formatada ao lado do texto, editando. */
  readonly preview: string;
  /** A coluna do lado: o modelo, o esforço e as permissões. */
  readonly howItRuns: string;
  /** Quantas escolhas de permissão, resumidas na linha que se abre. */
  readonly permissionsSummary: (count: number) => string;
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
  noAgentsYet: 'No agents yet.',
  noRoomsYet: 'No rooms yet.',
  mcp: 'MCP servers',
  mcpHint:
    'Which MCP servers of its account the agent can use, and which tools of each. The account chats use all of them.',
  noMcp: 'The accounts of this provider have no MCP server. Add them in Settings → Connections.',
  allTools: 'All tools',
  someTools: (count) => (count === 1 ? '1 tool' : `${String(count)} tools`),
  loadingTools: 'Listing the tools…',
  toolsFailed: 'Could not list the tools of this server.',
  evals: 'Evals',
  evalsHint:
    'Deterministic checks that run when the agent ends the turn of a task, in the folder it works in. Each passes only with exit code 0; if one fails, the agent gets the output to fix it.',
  noEvals: 'No eval yet: the work of the agent is accepted as it ends.',
  attempts: (count) => (count === 1 ? '1 round of work' : `${String(count)} rounds of work`),
  fewerAttempts: 'Fewer rounds',
  moreAttempts: 'More rounds',
  evalName: 'Name',
  script: 'Script',
  suite: 'Test suite',
  suiteId: 'Suite id (from .verbo/sandbox.yaml)',
  scriptText: 'Script (runs by its shebang, or by sh)',
  addEval: 'Add eval',
  removeEval: (name) => `Remove ${name}`,
  description: 'Description',
  descriptionHint: 'One line on what it does: it shows on the gallery card.',
  changeLook: 'Change icon and colour',
  lookDone: 'Done',
  unsaved: 'Unsaved changes',
  discard: 'Discard',
  save: 'Save',
  saved: 'Saved in the folder of the agent.',
  promptMode: 'Show the prompt',
  read: 'Read',
  edit: 'Edit',
  promptLines: (count) => `${String(count)} ${count === 1 ? 'line' : 'lines'} · Markdown`,
  preview: 'Preview',
  howItRuns: 'How it runs',
  permissionsSummary: (count) => `${String(count)} ${count === 1 ? 'choice' : 'choices'}`,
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
