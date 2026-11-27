import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos dos servidores MCP de uma conta, nas conexões. */
export interface Wording {
  /** O botão de uma conta que abre os MCPs dela. */
  readonly mcps: string;
  /** O título da janela dos MCPs de uma conta. */
  readonly mcpsOf: (label: string) => string;
  readonly mcpsHint: string;
  readonly check: string;
  readonly checkHint: string;
  readonly addServer: string;
  readonly serverName: string;
  readonly url: string;
  readonly headers: string;
  readonly headersHint: string;
  readonly add: string;
  /** Quantas ferramentas o servidor oferece. */
  readonly toolCount: (count: number) => string;
  readonly statuses: Readonly<Record<'connected' | 'failed' | 'needs-auth' | 'pending', string>>;
  readonly connectedServers: string;
  readonly available: string;
  readonly connectServer: string;
  readonly installed: string;
  readonly addHttp: string;
  readonly cancel: string;
  /** O que a janela diz quando a conta ainda não tem servidor nenhum. */
  readonly emptyTitle: string;
  readonly emptyHint: string;
}

const EN: Wording = {
  mcps: 'MCP servers',
  mcpsOf: (label) => `MCP · ${label}`,
  mcpsHint:
    'The MCP servers of this account. Its chats use all of them; each agent uses only the ones it is given.',
  check: 'Check',
  checkHint: 'Starts each server in the account and lists its tools.',
  addServer: 'Add a server',
  serverName: 'Name',
  url: 'URL',
  headers: 'Headers',
  headersHint: 'One per line: Authorization: Bearer …',
  add: 'Add',
  toolCount: (count) => (count === 1 ? '1 tool' : `${String(count)} tools`),
  statuses: {
    connected: 'Connected',
    failed: 'Failed',
    'needs-auth': 'Needs sign-in',
    pending: 'Starting',
  },
  connectedServers: 'Connected',
  available: 'Available',
  connectServer: 'Connect',
  installed: 'Connected',
  addHttp: 'Add via HTTP',
  cancel: 'Cancel',
  emptyTitle: 'No MCP server connected yet',
  emptyHint: 'Pick one from the list below, or add any server by its HTTP address.',
};

const PT: Wording = {
  mcps: 'Servidores MCP',
  mcpsOf: (label) => `MCP · ${label}`,
  mcpsHint:
    'Os servidores MCP desta conta. Os chats dela usam todos; cada agente usa só os que receber.',
  check: 'Verificar',
  checkHint: 'Sobe cada servidor na conta e lista as ferramentas dele.',
  addServer: 'Adicionar um servidor',
  serverName: 'Nome',
  url: 'URL',
  headers: 'Cabeçalhos',
  headersHint: 'Um por linha: Authorization: Bearer …',
  add: 'Adicionar',
  toolCount: (count) => (count === 1 ? '1 ferramenta' : `${String(count)} ferramentas`),
  statuses: {
    connected: 'Conectado',
    failed: 'Falhou',
    'needs-auth': 'Precisa de login',
    pending: 'Subindo',
  },
  connectedServers: 'Conectados',
  available: 'Disponíveis',
  connectServer: 'Conectar',
  installed: 'Conectado',
  addHttp: 'Adicionar via HTTP',
  cancel: 'Cancelar',
  emptyTitle: 'Nenhum MCP conectado ainda',
  emptyHint: 'Escolha um da lista abaixo, ou adicione qualquer servidor pelo endereço HTTP.',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos MCPs das conexões, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
