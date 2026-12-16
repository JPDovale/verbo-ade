import {
  Archive,
  Newspaper,
  FileText,
  GitBranch,
  CalendarClock,
  Pencil,
  ArchiveRestore,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Globe,
  RotateCw,
  Blocks,
  ChartNoAxesCombined,
  GitPullRequest,
  GitMerge,
  Hourglass,
  GitPullRequestClosed,
  Bot,
  ChevronRight,
  Brain,
  ChevronDown,
  CircleStop,
  CircleCheck,
  ImagePlus,
  MessagesSquare,
  SquareTerminal,
  Check,
  ChevronsUpDown,
  Container,
  CornerLeftUp,
  Copy,
  Download,
  KeyRound,
  LoaderCircle,
  LogIn,
  Mic,
  AudioLines,
  Maximize2,
  Minimize2,
  Minus,
  FlaskConical,
  LayoutGrid,
  UsersRound,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Rows2,
  ScrollText,
  Plug,
  Play,
  Plus,
  Settings,
  Folder,
  FolderCog,
  FolderOpen,
  Search,
  Server,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { ReactElement, SVGProps } from 'react';

/** Os ícones do app, pelo que significam (o desenho vem do lucide). */
/**
 * Os olhos de quem pergunta, como no rosto do agente (inclinados, abertos), com o ponto de
 * interrogação ao lado: no traço e no tamanho dos ícones do Lucide.
 */
function AskingEyes(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <svg
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      {...props}
    >
      <g fill="currentColor" stroke="none" transform="rotate(-14 9 14)">
        <ellipse cx="5.6" cy="14.2" rx="2.7" ry="4.6" />
        <ellipse cx="12.6" cy="14.2" rx="2.7" ry="4.6" />
      </g>
      <path d="M17.2 3.6a2.4 2.4 0 1 1 3.1 2.3c-.6.2-.9.7-.9 1.3v.4" />
      <path d="M19.4 11h.01" />
    </svg>
  );
}

const ICONS = {
  agents: Bot,
  rooms: UsersRound,
  /** A galeria dos agentes e das salas. */
  gallery: LayoutGrid,
  /** Os testes de um projeto. */
  lab: FlaskConical,
  /** Os sandboxes de um projeto: a aplicação no ar numa cópia. */
  sandbox: Container,
  /** O uso: o plano de cada conta e os tokens gastos. */
  usage: ChartNoAxesCombined,
  pull: GitPullRequest,
  /** Um PR mergeado. */
  merged: GitMerge,
  /** Um PR fechado sem merge. */
  closedPull: GitPullRequestClosed,
  /** A spec que a execução de um chat gerou. */
  spec: FileText,
  /** Uma worktree: a cópia de trabalho de uma branch. */
  worktree: GitBranch,
  settings: Settings,
  /** As configurações da pessoa num projeto. */
  folder: Folder,
  projectSettings: FolderCog,
  newProject: FolderOpen,
  /** Procurar numa lista (as conversas). */
  search: Search,
  minimize: Minus,
  maximize: Square,
  restore: Copy,
  /** Copiar um texto (uma resposta do chat). */
  copy: Copy,
  close: X,
  add: Plus,
  login: LogIn,
  test: Play,
  /** Esperando a vez numa fila. */
  queued: Hourglass,
  remove: Trash2,
  archive: Archive,
  unarchive: ArchiveRestore,
  resume: RotateCcw,
  ok: Check,
  subscription: UserRound,
  key: KeyRound,
  loading: LoaderCircle,
  connections: Plug,
  appearance: Palette,
  expand: ChevronsUpDown,
  collapse: PanelLeftClose,
  reveal: PanelLeftOpen,
  /** Recolher e abrir a seção lateral da direita de uma janela. */
  fold: PanelRightClose,
  unfold: PanelRightOpen,
  enlarge: Maximize2,
  shrink: Minimize2,
  shuffle: Shuffle,
  star: Sparkles,
  chats: MessagesSquare,
  attach: ImagePlus,
  send: ArrowUp,
  stop: CircleStop,
  terminal: SquareTerminal,
  /** A saída de uma aplicação. */
  logs: ScrollText,
  /** Dividir uma seção em duas, uma em cima da outra. */
  split: Rows2,
  more: ChevronRight,
  thought: Brain,
  /** Uma árvore aberta embaixo do item (os agentes de uma sala): clicar recolhe. */
  foldTree: ChevronDown,
  /** Uma árvore recolhida: clicar mostra. */
  unfoldTree: ChevronRight,
  /** Os servidores MCP de uma conta. */
  mcp: Blocks,
  /** Um pedido do assistente esperando a pessoa (uma permissão, perguntas): os olhos que perguntam. */
  ask: AskingEyes,
  /** Os servidores: o desta máquina e os remotos. */
  /** O navegador embutido. */
  browser: Globe,
  /** As automações: os gatilhos que disparam os agentes no horário. */
  automations: CalendarClock,
  edit: Pencil,
  /** Voltar e avançar no histórico, e recarregar (no navegador). */
  back: ArrowLeft,
  forward: ArrowRight,
  reload: RotateCw,
  /** Uma versão nova do app, baixada e pronta para instalar. */
  update: Download,
  /** Ditar: gravar a voz e transcrever. */
  record: Mic,
  /** Concluir o ditado: parar de gravar e transcrever o que foi dito. */
  finishRecording: CircleCheck,
  /** A transcrição de voz (a página das gravações). */
  transcription: AudioLines,
  /** As novidades: o que mudou em cada versão do app. */
  changelog: Newspaper,
  /** As máquinas: esta e as remotas, cada uma com o servidor do Verbo rodando nela. */
  machines: Server,
  /** A pasta de cima, ao navegar as pastas de uma máquina. */
  parent: CornerLeftUp,
} as const;

/* Cada classe opcional já traz o espaço antes dela: a classe final não sobra espaço nenhum. */
const SIZES = { tiny: 'size-3.5', small: 'size-4', medium: 'size-5.5', large: 'size-6' } as const;
const TONES = {
  inherit: '',
  faint: ' text-faint',
  positive: ' text-positive',
  accent: ' text-accent',
  danger: ' text-danger',
} as const;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  readonly name: IconName;
  readonly size?: keyof typeof SIZES;
  /** A cor; por padrão, a do texto em volta. */
  readonly tone?: keyof typeof TONES;
}

/** Um ícone, decorativo (quem o usa dá o nome acessível), num traço fino. O de carregando gira. */
export function Icon({ name, size = 'medium', tone = 'inherit' }: IconProps): ReactElement {
  const Drawing = ICONS[name];
  const spin = name === 'loading' ? ' animate-spin' : '';
  return (
    <Drawing
      aria-hidden
      className={`shrink-0 ${SIZES[size]}${TONES[tone]}${spin}`}
      data-icon={name}
      strokeWidth={1.75}
    />
  );
}
