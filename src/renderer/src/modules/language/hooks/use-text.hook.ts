import { useSyncExternalStore } from 'react';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import type { StarColor, StarShape } from '../../../../../shared/schemas/star.schema';

/** Os esforços que algum modelo aceita (o Claude Code não tem o mínimo; o Codex tem). */
type Effort = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/** As escolhas de permissão: a do Claude Code e as do Codex. */
type PermissionChoice = 'permissionMode' | 'approvalPolicy' | 'sandbox' | 'network' | 'webSearch';

/** O que vale para uma ferramenta do Claude Code. */
type ToolRule = 'ask' | 'allow' | 'deny';

/** Os textos da interface, um por lugar onde aparecem. */
export interface Texts {
  /** O idioma destes textos (para quem guarda textos próprios, como os chats). */
  readonly locale: Language;
  readonly minimize: string;
  readonly maximize: string;
  readonly restore: string;
  readonly close: string;
  readonly agents: string;
  readonly chats: string;
  readonly settings: string;
  readonly connections: string;
  readonly appearance: string;
  /** A página dos servidores (o desta máquina e os remotos) e das máquinas pareadas. */
  readonly machines: string;
  readonly theme: string;
  readonly themeHint: string;
  readonly icons: string;
  readonly iconsHint: string;
  readonly font: string;
  readonly fontHint: string;
  readonly fontDefault: string;
  readonly language: string;
  readonly languageHint: string;
  readonly connect: string;
  readonly connectAnother: string;
  readonly connectTo: (name: string) => string;
  readonly checking: string;
  readonly connected: string;
  readonly signInAgain: string;
  readonly test: string;
  readonly remove: string;
  readonly openingLogin: string;
  readonly continueInBrowser: string;
  readonly openAgain: string;
  readonly code: string;
  readonly send: string;
  readonly tryAgain: string;
  readonly subscription: string;
  readonly newAgent: string;
  readonly firstAgent: string;
  readonly creatorHint: string;
  readonly draft: string;
  readonly agentsFailed: string;
  readonly codename: string;
  readonly anotherCodename: string;
  readonly noCodename: string;
  readonly agentName: string;
  readonly shape: string;
  readonly color: string;
  readonly model: string;
  readonly connectProvider: string;
  readonly noConnection: string;
  readonly modelHint: string;
  readonly effort: string;
  readonly effortHint: string;
  readonly prompt: string;
  readonly promptHint: string;
  readonly cancel: string;
  readonly create: string;
  readonly noPrompt: string;
  readonly permissions: string;
  readonly tools: string;
  readonly permission: Readonly<Record<PermissionChoice, { title: string; hint: string }>>;
  readonly permissionOptions: Readonly<Record<string, string>>;
  readonly rules: Readonly<Record<ToolRule, string>>;
  readonly toolHints: Readonly<Record<string, string>>;
  readonly rooms: string;
  readonly collapseSidebar: string;
  readonly resize: string;
  readonly revealSidebar: string;
  readonly welcomeTitle: string;
  readonly welcomeHint: string;
  readonly welcomeConnectHint: string;
  readonly connectAccount: string;
  readonly newChat: string;
  readonly createNewAgent: string;
  readonly newRoom: string;
  readonly firstRoom: string;
  readonly roomHint: string;
  readonly roomName: string;
  readonly brief: string;
  readonly briefHint: string;
  readonly noBrief: string;
  readonly members: string;
  readonly needAgents: string;
  readonly join: string;
  readonly leave: string;
  readonly lead: string;
  readonly makeLead: string;
  readonly flow: string;
  readonly flowNeedsTwo: string;
  readonly noLinks: string;
  readonly calls: string;
  readonly reportsTo: string;
  readonly callLink: (from: string, to: string) => string;
  readonly reportLink: (from: string, to: string) => string;
  readonly createRoom: string;
  readonly removeRoom: string;
  readonly roomTaken: string;
  readonly roomNeedsAgent: string;
  readonly roomsFailed: string;
  readonly shapes: Readonly<Record<StarShape, string>>;
  readonly colors: Readonly<Record<StarColor, string>>;
  readonly efforts: Readonly<Record<Effort, string>>;
}

const EN: Texts = {
  locale: 'en',
  minimize: 'Minimize',
  maximize: 'Maximize',
  restore: 'Restore',
  close: 'Close',
  agents: 'Agents',
  chats: 'Chats',
  settings: 'Settings',
  connections: 'Connections',
  appearance: 'Appearance',
  machines: 'Machines',
  theme: 'Theme',
  themeHint: 'The colours of the whole app.',
  icons: 'Icons',
  iconsHint: 'How agents and providers are drawn. Add your own in ~/.verbo-ade/icons.',
  font: 'Font',
  fontHint: 'The typeface of the whole app, from the ones installed.',
  fontDefault: 'Geist (default)',
  language: 'Language',
  languageHint: 'The language of the interface.',
  connect: 'Connect',
  connectAnother: 'Connect another account',
  connectTo: (name) => `Connect ${name}`,
  checking: 'Checking',
  connected: 'Connected',
  signInAgain: 'Sign in again',
  test: 'Test',
  remove: 'Remove',
  openingLogin: 'Opening the sign-in…',
  continueInBrowser: 'Continue in the browser',
  openAgain: 'Open again',
  code: 'Code',
  send: 'Send',
  tryAgain: 'Try again',
  subscription: 'Subscription',
  newAgent: 'New agent',
  firstAgent: 'Your first agent',
  creatorHint: 'It gets a star as its codename; the rest is up to you.',
  draft: 'new',
  agentsFailed: 'Could not read the agents.',
  codename: 'Codename',
  anotherCodename: 'Draw another codename',
  noCodename: 'Every star in the catalogue already has an agent.',
  agentName: 'Agent name',
  shape: 'Shape',
  color: 'Colour',
  model: 'Model',
  connectProvider: 'Connect a provider',
  noConnection: 'No account connected',
  modelHint: 'Who does the thinking.',
  effort: 'Effort',
  effortHint: 'How much it thinks before acting.',
  prompt: 'What this agent does',
  promptHint: 'Describe its role, how it works and what it should never do.',
  cancel: 'Cancel',
  create: 'Create agent',
  noPrompt: 'No prompt yet.',
  permissions: 'Permissions',
  tools: 'Tools',
  permission: {
    permissionMode: { title: 'Permission mode', hint: 'How Claude Code asks before acting.' },
    approvalPolicy: { title: 'Approvals', hint: 'When Codex stops to ask.' },
    sandbox: { title: 'Sandbox', hint: 'What its commands can touch.' },
    network: { title: 'Network', hint: 'Whether commands in the sandbox reach the network.' },
    webSearch: { title: 'Web search', hint: 'Whether it searches the web, and how fresh.' },
  },
  permissionOptions: {
    default: 'Ask',
    acceptEdits: 'Accept edits',
    plan: 'Plan only',
    dontAsk: "Don't ask (deny the rest)",
    auto: 'Auto',
    bypassPermissions: 'No restrictions',
    untrusted: 'Trusted commands only',
    'on-failure': 'When a command fails',
    'on-request': 'When it asks',
    never: 'Never',
    'read-only': 'Read only',
    'workspace-write': 'Write in the folder',
    'danger-full-access': 'Full access',
    off: 'Off',
    on: 'On',
    disabled: 'Off',
    cached: 'Cached',
    live: 'Live',
  },
  rules: { ask: 'Follow the mode', allow: 'Always allowed', deny: 'Blocked' },
  toolHints: {
    Read: 'Reads files.',
    Glob: 'Finds files by name.',
    Grep: 'Searches inside files.',
    Edit: 'Changes parts of a file.',
    Write: 'Writes whole files.',
    NotebookEdit: 'Edits notebooks.',
    Bash: 'Runs shell commands.',
    WebFetch: 'Reads web pages.',
    WebSearch: 'Searches the web.',
    Agent: 'Starts subagents.',
    TodoWrite: 'Keeps a task list.',
  },
  rooms: 'Rooms',
  collapseSidebar: 'Hide the sidebar',
  resize: 'Drag to resize',
  revealSidebar: 'Show the sidebar',
  welcomeTitle: 'Welcome to Verbo ADE',
  welcomeHint: 'Your agents and their rooms, side by side. Start by creating an agent.',
  welcomeConnectHint:
    'Verbo ADE works through your own Claude Code or Codex account. Connect one to start.',
  connectAccount: 'Connect an account',
  newChat: 'New chat',
  createNewAgent: 'Create a new agent',
  newRoom: 'New room',
  firstRoom: 'Your first room',
  roomHint: 'Bring agents together and say who calls whom and who reports to whom.',
  roomName: 'Room name',
  brief: 'Mission',
  briefHint: 'What this room does together, and how the agents split the work.',
  noBrief: 'No mission yet.',
  members: 'Agents',
  needAgents: 'Create agents before putting a room together.',
  join: 'Add',
  leave: 'Take out',
  lead: 'Lead',
  makeLead: 'Make lead',
  flow: 'Flow',
  flowNeedsTwo: 'Add two agents or more to wire the flow.',
  noLinks: 'Nobody is wired yet.',
  calls: 'Calls',
  reportsTo: 'Reports to',
  callLink: (from, to) => `${from} calls ${to}`,
  reportLink: (from, to) => `${from} reports to ${to}`,
  createRoom: 'Create room',
  removeRoom: 'Delete room',
  roomTaken: 'There is already a room with this name.',
  roomNeedsAgent: 'A room needs at least one agent. Create one first.',
  roomsFailed: 'Could not read the rooms.',
  shapes: {
    classic: 'Classic',
    chubby: 'Chubby',
    pointy: 'Pointy',
    sparkle: 'Sparkle',
    twinkle: 'Twinkle',
    hexa: 'Hexagram',
    hepta: 'Heptagram',
    burst: 'Burst',
    sun: 'Sun',
    flower: 'Flower',
  },
  colors: {
    red: 'Red',
    coral: 'Coral',
    orange: 'Orange',
    amber: 'Amber',
    yellow: 'Yellow',
    lime: 'Lime',
    green: 'Green',
    mint: 'Mint',
    teal: 'Teal',
    cyan: 'Cyan',
    sky: 'Sky',
    blue: 'Blue',
    indigo: 'Indigo',
    violet: 'Violet',
    pink: 'Pink',
    rose: 'Rose',
  },
  efforts: {
    minimal: 'Minimal',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    xhigh: 'Extra high',
    max: 'Max',
  },
};

const PT: Texts = {
  locale: 'pt',
  minimize: 'Minimizar',
  maximize: 'Maximizar',
  restore: 'Restaurar',
  close: 'Fechar',
  agents: 'Agentes',
  chats: 'Chats',
  settings: 'Configurações',
  connections: 'Conexões',
  appearance: 'Aparência',
  machines: 'Máquinas',
  theme: 'Tema',
  themeHint: 'As cores do app inteiro.',
  icons: 'Ícones',
  iconsHint: 'Como os agentes e os provedores são desenhados. Os seus ficam em ~/.verbo-ade/icons.',
  font: 'Fonte',
  fontHint: 'A letra do app inteiro, entre as instaladas.',
  fontDefault: 'Geist (padrão)',
  language: 'Idioma',
  languageHint: 'O idioma da interface.',
  connect: 'Conectar',
  connectAnother: 'Conectar outra conta',
  connectTo: (name) => `Conectar ${name}`,
  checking: 'Verificando',
  connected: 'Conectada',
  signInAgain: 'Entrar de novo',
  test: 'Testar',
  remove: 'Remover',
  openingLogin: 'Abrindo o login…',
  continueInBrowser: 'Continue no navegador',
  openAgain: 'Abrir de novo',
  code: 'Código',
  send: 'Enviar',
  tryAgain: 'Tentar de novo',
  subscription: 'Assinatura',
  newAgent: 'Novo agente',
  firstAgent: 'Seu primeiro agente',
  creatorHint: 'Ele ganha uma estrela como codinome; o resto é com você.',
  draft: 'novo',
  agentsFailed: 'Não deu para ler os agentes.',
  codename: 'Codinome',
  anotherCodename: 'Sortear outro codinome',
  noCodename: 'Todas as estrelas do catálogo já têm um agente.',
  agentName: 'Nome do agente',
  shape: 'Formato',
  color: 'Cor',
  model: 'Modelo',
  connectProvider: 'Conectar um provedor',
  noConnection: 'Nenhuma conta conectada',
  modelHint: 'Quem pensa por ele.',
  effort: 'Esforço',
  effortHint: 'Quanto ele pensa antes de agir.',
  prompt: 'O que este agente faz',
  promptHint: 'Descreva o papel dele, como trabalha e o que nunca deve fazer.',
  cancel: 'Cancelar',
  create: 'Criar agente',
  noPrompt: 'Sem prompt ainda.',
  permissions: 'Permissões',
  tools: 'Ferramentas',
  permission: {
    permissionMode: {
      title: 'Modo de permissão',
      hint: 'Como o Claude Code pergunta antes de agir.',
    },
    approvalPolicy: { title: 'Aprovações', hint: 'Quando o Codex para e pergunta.' },
    sandbox: { title: 'Sandbox', hint: 'O que os comandos dele podem tocar.' },
    network: { title: 'Rede', hint: 'Se os comandos da sandbox chegam à rede.' },
    webSearch: { title: 'Busca na web', hint: 'Se ele busca na web, e quão atual.' },
  },
  permissionOptions: {
    default: 'Perguntar',
    acceptEdits: 'Aceitar edições',
    plan: 'Só planejar',
    dontAsk: 'Não perguntar (nega o resto)',
    auto: 'Automático',
    bypassPermissions: 'Sem restrições',
    untrusted: 'Só comandos confiáveis',
    'on-failure': 'Quando um comando falhar',
    'on-request': 'Quando ele pedir',
    never: 'Nunca',
    'read-only': 'Só leitura',
    'workspace-write': 'Escrever na pasta',
    'danger-full-access': 'Acesso total',
    off: 'Desligada',
    on: 'Ligada',
    disabled: 'Desligada',
    cached: 'Do cache',
    live: 'Ao vivo',
  },
  rules: { ask: 'Conforme o modo', allow: 'Sempre liberada', deny: 'Bloqueada' },
  toolHints: {
    Read: 'Lê arquivos.',
    Glob: 'Acha arquivos pelo nome.',
    Grep: 'Busca dentro dos arquivos.',
    Edit: 'Muda trechos de um arquivo.',
    Write: 'Escreve arquivos inteiros.',
    NotebookEdit: 'Edita notebooks.',
    Bash: 'Roda comandos no terminal.',
    WebFetch: 'Lê páginas da web.',
    WebSearch: 'Busca na web.',
    Agent: 'Inicia subagentes.',
    TodoWrite: 'Mantém uma lista de tarefas.',
  },
  rooms: 'Salas',
  collapseSidebar: 'Recolher a barra lateral',
  resize: 'Arraste para redimensionar',
  revealSidebar: 'Mostrar a barra lateral',
  welcomeTitle: 'Boas-vindas ao Verbo ADE',
  welcomeHint: 'Seus agentes e as salas deles, lado a lado. Comece criando um agente.',
  welcomeConnectHint:
    'O Verbo ADE trabalha pela sua própria conta do Claude Code ou do Codex. Conecte uma para começar.',
  connectAccount: 'Conectar uma conta',
  newChat: 'Novo chat',
  createNewAgent: 'Criar novo agente',
  newRoom: 'Nova sala',
  firstRoom: 'Sua primeira sala',
  roomHint: 'Junte agentes e diga quem chama quem e quem reporta a quem.',
  roomName: 'Nome da sala',
  brief: 'Missão',
  briefHint: 'O que essa sala faz junta, e como os agentes dividem o trabalho.',
  noBrief: 'Sem missão ainda.',
  members: 'Agentes',
  needAgents: 'Crie agentes antes de montar uma sala.',
  join: 'Adicionar',
  leave: 'Tirar',
  lead: 'Líder',
  makeLead: 'Tornar líder',
  flow: 'Fluxo',
  flowNeedsTwo: 'Adicione dois agentes ou mais para ligar o fluxo.',
  noLinks: 'Ninguém está ligado ainda.',
  calls: 'Chama',
  reportsTo: 'Reporta a',
  callLink: (from, to) => `${from} chama ${to}`,
  reportLink: (from, to) => `${from} reporta a ${to}`,
  createRoom: 'Criar sala',
  removeRoom: 'Apagar sala',
  roomTaken: 'Já existe uma sala com esse nome.',
  roomNeedsAgent: 'Uma sala precisa de ao menos um agente. Crie um antes.',
  roomsFailed: 'Não deu para ler as salas.',
  shapes: {
    classic: 'Clássica',
    chubby: 'Gordinha',
    pointy: 'Pontuda',
    sparkle: 'Brilho',
    twinkle: 'Cintilante',
    hexa: 'Hexagrama',
    hepta: 'Heptagrama',
    burst: 'Explosão',
    sun: 'Sol',
    flower: 'Flor',
  },
  colors: {
    red: 'Vermelho',
    coral: 'Coral',
    orange: 'Laranja',
    amber: 'Âmbar',
    yellow: 'Amarelo',
    lime: 'Lima',
    green: 'Verde',
    mint: 'Menta',
    teal: 'Verde-azulado',
    cyan: 'Ciano',
    sky: 'Céu',
    blue: 'Azul',
    indigo: 'Índigo',
    violet: 'Violeta',
    pink: 'Rosa',
    rose: 'Rosado',
  },
  efforts: {
    minimal: 'Mínimo',
    low: 'Baixo',
    medium: 'Médio',
    high: 'Alto',
    xhigh: 'Muito alto',
    max: 'Máximo',
  },
};

const TEXTS: Readonly<Record<Language, Texts>> = { en: EN, pt: PT };

/** O idioma da página: o `lang` do <html> (o usePreferences o põe); sem ele, inglês. */
function pageLanguage(): Language {
  return document.documentElement.lang === 'pt' ? 'pt' : 'en';
}

/** Avisa a cada troca do `lang` do <html>; devolve como parar de avisar. */
function watchLanguage(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  return () => observer.disconnect();
}

/**
 * Os textos da interface no idioma escolhido. O idioma mora no `lang` do <html>: o hook o lê e
 * acompanha as trocas, então qualquer componente pega os textos sem recebê-los por props.
 */
export function useText(): Texts {
  return TEXTS[useSyncExternalStore(watchLanguage, pageLanguage)];
}
