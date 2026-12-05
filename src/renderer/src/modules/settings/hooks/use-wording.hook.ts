import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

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

const EN: Wording = {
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

const PT: Wording = {
  mcps: 'Servidores MCP',
  mcpsOf: (label) => `MCP · ${label}`,
  check: 'Verificar',
  checkHint: 'Sobe cada servidor na conta e lista as ferramentas dele.',
  addServer: 'Adicionar um servidor',
  serverName: 'Nome',
  url: 'URL',
  headers: 'Cabeçalhos',
  headersHint: 'Um por linha: Authorization: Bearer …',
  command: 'Comando',
  env: 'Variáveis de ambiente',
  envHint: 'Uma por linha: NOME=valor',
  add: 'Adicionar',
  toolCount: (count) => (count === 1 ? '1 ferramenta' : `${String(count)} ferramentas`),
  statuses: {
    connected: 'Conectado',
    failed: 'Falhou',
    'needs-auth': 'Precisa de login',
    pending: 'Subindo',
  },
  connectedServers: 'Conectados',
  connectServer: 'Conectar',
  installed: 'Conectado',
  addHttp: 'Adicionar via HTTP',
  addStdio: 'Adicionar comando local',
  cancel: 'Cancelar',
  emptyTitle: 'Nenhum MCP conectado ainda',
  emptyHint:
    'Escolha um da lista abaixo, ou adicione qualquer servidor pelo endereço HTTP ou por um comando local.',
  hostHint: 'A conta que os agentes usam para pull requests, checks e issues.',
  connectTo: (host) => `Conectar ao ${host}`,
  typeCode: (host) => `Digite este código na página do ${host}:`,
  openHost: (host) => `Abrir o ${host}`,
  waitingHost: (host) => `Esperando você entrar no ${host}…`,
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos das conexões (os MCPs e a hospedagem do código), no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
