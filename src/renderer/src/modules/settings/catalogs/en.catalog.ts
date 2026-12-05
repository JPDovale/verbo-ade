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
  readonly connectTo: (host: string) => string;
  readonly typeCode: (host: string) => string;
  readonly openHost: (host: string) => string;
  readonly waitingHost: (host: string) => string;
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
  connectTo: (host) => `Connect to ${host}`,
  typeCode: (host) => `Type this code on the ${host} page:`,
  openHost: (host) => `Open ${host}`,
  waitingHost: (host) => `Waiting for you to sign in on ${host}…`,
};
