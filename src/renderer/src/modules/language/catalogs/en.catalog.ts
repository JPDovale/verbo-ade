import type { RemoteState } from '../../../../../shared/schemas/remote.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import type { StarColor } from '../../../../../shared/schemas/star.schema';

/** O que vale para uma ferramenta do Claude Code. */
type ToolRule = 'ask' | 'allow' | 'deny';

/**
 * Os estados de uma execução (um teste, um comando da fila, um gatilho), como aparecem no meio de
 * uma linha: os módulos usam estes em vez de repetir os seus.
 */
type State = 'queued' | 'running' | 'waiting' | 'passed' | 'failed' | 'cancelled' | 'error';

/** Os textos da interface, um por lugar onde aparecem. */
export interface Texts {
  /** O idioma destes textos (para quem guarda textos próprios, como os chats). */
  readonly locale: Language;
  /** O nome do app, igual nos dois idiomas. */
  readonly product: string;
  /** Os estados de uma execução, em minúsculas, comuns aos módulos. */
  readonly states: Readonly<Record<State, string>>;
  readonly minimize: string;
  readonly maximize: string;
  readonly restore: string;
  readonly close: string;
  readonly agents: string;
  readonly chats: string;
  /** A seção de trabalho na barra de atividades e a barra lateral dela. */
  readonly conversations: string;
  readonly settings: string;
  readonly connections: string;
  /** A página do uso: o plano de cada conta e os tokens gastos. */
  readonly usage: string;
  /** A página da máquina: quantos trabalhos rodam ao mesmo tempo nela, somando os projetos. */
  readonly machine: string;
  readonly appearance: string;
  /** A página da transcrição de voz (o modelo de fala e as gravações). */
  readonly transcription: string;
  /** A página das novidades: o que mudou em cada versão do app. */
  readonly changelog: string;
  /** A página das máquinas: esta e as remotas, cada uma com o servidor do Verbo rodando nela. */
  readonly machines: string;
  /** Como a interface está com uma máquina, numa palavra (o ponto de estado dela na faixa e na barra). */
  readonly machineStates: Readonly<Record<RemoteState, string>>;
  readonly theme: string;
  readonly themeHint: string;
  readonly font: string;
  readonly fontHint: string;
  readonly fontDefault: string;
  readonly language: string;
  readonly languageHint: string;
  /** O modo foco (Aparência): um chat por vez na área inteira, sem dividir a tela. */
  readonly focusMode: string;
  readonly focusModeHint: string;
  /** O vidro das janelas (Aparência): o estilo, a transparência, o desfoque e o fundo atrás delas. */
  readonly glass: string;
  readonly glassHint: string;
  readonly glassLiquid: string;
  readonly glassFrosted: string;
  readonly glassClear: string;
  readonly glassOff: string;
  readonly glassCustom: string;
  readonly transparency: string;
  readonly transparencyHint: string;
  readonly blur: string;
  readonly blurHint: string;
  readonly backdrop: string;
  readonly backdropHint: string;
  readonly backdropAscii: string;
  readonly backdropImage: string;
  readonly wallpaperPick: string;
  readonly backdropPlain: string;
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
  readonly enterCode: string;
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
  readonly icon: string;
  readonly iconSearch: string;
  readonly noIcons: string;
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
  /**
   * O nome e a frase de cada escolha de permissão, pela chave do runtime que o harness declara (uma
   * que não está aqui mostra a chave).
   */
  readonly permission: Readonly<Record<string, { title: string; hint: string }>>;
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
  readonly colors: Readonly<Record<StarColor, string>>;
  /** O nome de cada esforço que algum harness aceita (um que não está aqui mostra o id). */
  readonly efforts: Readonly<Record<string, string>>;
}

export const enCatalog: Texts = {
  locale: 'en',
  product: 'Verbo ADE',
  states: {
    queued: 'queued',
    running: 'running',
    waiting: 'waiting',
    passed: 'passed',
    failed: 'failed',
    cancelled: 'cancelled',
    error: 'error',
  },
  minimize: 'Minimize',
  maximize: 'Maximize',
  restore: 'Restore',
  close: 'Close',
  agents: 'Agents',
  chats: 'Chats',
  conversations: 'Conversations',
  settings: 'Settings',
  connections: 'Connections',
  usage: 'Usage',
  machine: 'Machine',
  appearance: 'Appearance',
  transcription: 'Transcription',
  changelog: "What's new",
  machines: 'Machines',
  machineStates: {
    connected: 'Connected',
    connecting: 'Connecting',
    offline: 'No answer',
    untrusted: 'Key not checked',
    unauthorized: 'Access denied',
    missing: 'Server not installed',
    stopped: 'Server stopped',
    incompatible: 'Incompatible version',
  },
  theme: 'Theme',
  themeHint: 'The colours of the whole app.',
  font: 'Font',
  fontHint: 'The typeface of the whole app, from the ones installed.',
  fontDefault: 'Geist (default)',
  language: 'Language',
  languageHint: 'The language of the interface.',
  focusMode: 'Focus mode',
  focusModeHint:
    'One chat at a time fills the whole area, without splitting the screen; switch from the sidebar or the tabs.',
  glass: 'Glass',
  glassHint: 'How the windows let the background of the app through.',
  glassLiquid: 'Liquid Glass (default)',
  glassFrosted: 'Frosted',
  glassClear: 'Clear',
  glassOff: 'Off (solid windows)',
  glassCustom: 'Custom',
  transparency: 'Transparency',
  transparencyHint: 'How much of the background shows through the windows.',
  blur: 'Blur',
  blurHint: 'How blurred the background looks behind the windows.',
  backdrop: 'Background',
  backdropHint: 'What sits behind the windows: the pulsar, an image of yours or the theme colour.',
  backdropAscii: 'Pulsar in ASCII art (animated)',
  backdropImage: 'Image',
  wallpaperPick: 'Choose a background image',
  backdropPlain: 'Plain (theme colour)',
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
  enterCode: 'Enter this code on the page:',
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
  icon: 'Icon',
  iconSearch: 'Search an icon by its name in English: bug, rocket, book…',
  noIcons: 'No icon with that name.',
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
    networkAccess: { title: 'Network', hint: 'Whether commands in the sandbox reach the network.' },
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
