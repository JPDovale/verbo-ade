/** Os textos das conexões: os servidores MCP de uma conta e a conta da hospedagem do código. */
export interface Wording {
  /** O botão de uma conta que abre os MCPs dela. */
  readonly mcps: string;
  /** O título da janela dos MCPs de uma conta. */
  readonly mcpsOf: (label: string) => string;
  readonly check: string;
  readonly checkHint: string;
  readonly addServer: string;
  readonly serverName: string;
  readonly url: string;
  readonly headers: string;
  readonly headersHint: string;
  /** A linha de comando de um servidor local e as variáveis de ambiente dele. */
  readonly command: string;
  readonly env: string;
  readonly envHint: string;
  readonly add: string;
  /** Quantas ferramentas o servidor oferece. */
  readonly toolCount: (count: number) => string;
  readonly statuses: Readonly<Record<'connected' | 'failed' | 'needs-auth' | 'pending', string>>;
  readonly connectedServers: string;
  readonly connectServer: string;
  readonly installed: string;
  readonly addHttp: string;
  readonly addStdio: string;
  readonly cancel: string;
  /** O que a janela diz quando a conta ainda não tem servidor nenhum. */
  readonly emptyTitle: string;
  readonly emptyHint: string;
  /** O cartão da hospedagem do código e a janela de conectar uma conta dela, pelo nome dela. */
  readonly hostHint: string;
  /** Com máquinas remotas ligadas, de qual máquina é a página aberta (as que são da máquina em foco). */
  readonly onMachine: (name: string) => string;
  readonly connectTo: (host: string) => string;
  readonly typeCode: (host: string) => string;
  readonly openHost: (host: string) => string;
  readonly waitingHost: (host: string) => string;
  /** A página Uso: o plano de cada conta e os tokens gastos nesta máquina. */
  readonly usage: {
    readonly plans: string;
    readonly noPlans: string;
    readonly tokens: string;
    /** O período dos gráficos, em dias. */
    readonly lastDays: (days: string) => string;
    readonly loading: string;
    readonly empty: string;
    readonly perDay: string;
    readonly byAccount: string;
    readonly byAgent: string;
    readonly byModel: string;
    readonly byProject: string;
    /** O nome de uma fatia sem dono: o chat livre (sem agente), sem modelo, fora de um projeto. */
    readonly noAgent: string;
    readonly noModel: string;
    readonly noProject: string;
    readonly input: string;
    readonly cacheRead: string;
    readonly cacheWrite: string;
    readonly output: string;
    /** O total de uma fatia ou de um dia, já escrito. */
    readonly total: (count: string) => string;
  };
  /** A página das novidades: o que mudou em cada versão. */
  readonly changelog: {
    /** A marca da versão que está rodando. */
    readonly installed: string;
    /** O nome do cartão de uma versão, que abre o que mudou nela. */
    readonly open: (version: string) => string;
    /** Uma versão sem nada escrito. */
    readonly empty: string;
  };
  /** A página Máquina: quantos trabalhos rodam ao mesmo tempo nela, somando todos os projetos. */
  readonly machine: {
    readonly intro: string;
    readonly tests: string;
    readonly sandboxes: string;
    readonly commands: string;
    /** Os comandos que os agentes deixam rodando em background (fora da fila de comandos). */
    readonly background: string;
    /** A frase curta de cada linha, abaixo do nome do limite. */
    readonly testsHint: string;
    readonly sandboxesHint: string;
    readonly commandsHint: string;
    readonly backgroundHint: string;
    /** Um limite vazio: só o de cada projeto vale. */
    readonly none: string;
    readonly loading: string;
  };
}

export const enCatalog: Wording = {
  mcps: 'MCP servers',
  mcpsOf: (label) => `MCP · ${label}`,
  check: 'Check',
  checkHint: 'Starts each server in the account and lists its tools.',
  addServer: 'Add a server',
  serverName: 'Name',
  url: 'URL',
  headers: 'Headers',
  headersHint: 'One per line: Authorization: Bearer …',
  command: 'Command',
  env: 'Environment variables',
  envHint: 'One per line: NAME=value',
  add: 'Add',
  toolCount: (count) => (count === 1 ? '1 tool' : `${String(count)} tools`),
  statuses: {
    connected: 'Connected',
    failed: 'Failed',
    'needs-auth': 'Needs sign-in',
    pending: 'Starting',
  },
  connectedServers: 'Connected',
  connectServer: 'Connect',
  installed: 'Connected',
  addHttp: 'Add via HTTP',
  addStdio: 'Add a local command',
  cancel: 'Cancel',
  emptyTitle: 'No MCP server connected yet',
  emptyHint:
    'Pick one from the list below, or add any server by its HTTP address or a local command.',
  hostHint: 'The account the agents use for pull requests, checks and issues.',
  onMachine: (name) => `on ${name}`,
  connectTo: (host) => `Connect to ${host}`,
  typeCode: (host) => `Type this code on the ${host} page:`,
  openHost: (host) => `Open ${host}`,
  waitingHost: (host) => `Waiting for you to sign in on ${host}…`,
  usage: {
    plans: 'Plans',
    noPlans: 'No connected account reports its plan usage.',
    tokens: 'Tokens',
    lastDays: (days) => `${days} days`,
    loading: 'Loading…',
    empty: 'No tokens recorded in this period.',
    perDay: 'Tokens per day',
    byAccount: 'By account',
    byAgent: 'By agent',
    byModel: 'By model',
    byProject: 'By project',
    noAgent: 'No agent',
    noModel: 'No model',
    noProject: 'No project',
    input: 'Input',
    cacheRead: 'Cache read',
    cacheWrite: 'Cache write',
    output: 'Output',
    total: (count) => `${count} tokens`,
  },
  changelog: {
    installed: 'Installed',
    open: (version) => `What changed in ${version}`,
    empty: 'Nothing written for this version.',
  },
  machine: {
    intro: 'How many jobs run at the same time on this machine, adding up every project',
    tests: 'Test runs',
    sandboxes: 'Sandboxes up',
    commands: 'Queued commands',
    background: 'Background commands',
    testsHint: 'How many run together; the others wait in line.',
    sandboxesHint: 'How many stay up together; the others wait.',
    commandsHint: 'Those that match the queue of each project.',
    backgroundHint:
      'Those the agents leave running in background, adding up every chat and project, outside the command queue. Default: 8.',
    none: 'No limit',
    loading: 'Loading…',
  },
};
