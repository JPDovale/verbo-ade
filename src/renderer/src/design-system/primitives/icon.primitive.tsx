import {
  Bot,
  Check,
  Copy,
  KeyRound,
  LoaderCircle,
  LogIn,
  Minus,
  Palette,
  Plug,
  Play,
  Plus,
  Settings,
  Square,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { ReactElement } from 'react';

/** Os ícones do app, pelo que significam (o desenho vem do lucide). */
const ICONS = {
  agents: Bot,
  settings: Settings,
  minimize: Minus,
  maximize: Square,
  restore: Copy,
  close: X,
  add: Plus,
  login: LogIn,
  test: Play,
  remove: Trash2,
  ok: Check,
  subscription: UserRound,
  key: KeyRound,
  loading: LoaderCircle,
  connections: Plug,
  appearance: Palette,
} as const;

const SIZES = { tiny: 'size-3', small: 'size-3.5', medium: 'size-4.5' } as const;
const TONES = {
  inherit: '',
  faint: 'text-faint',
  positive: 'text-positive',
  accent: 'text-accent',
} as const;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  readonly name: IconName;
  readonly size?: keyof typeof SIZES;
  /** A cor; por padrão, a do texto em volta. */
  readonly tone?: keyof typeof TONES;
}

/** Um ícone, decorativo (quem o usa dá o nome acessível). O de carregando gira. */
export function Icon({ name, size = 'medium', tone = 'inherit' }: IconProps): ReactElement {
  const Drawing = ICONS[name];
  const spin = name === 'loading' ? 'animate-spin' : '';
  return (
    <Drawing
      aria-hidden
      className={`shrink-0 ${SIZES[size]} ${TONES[tone]} ${spin}`}
      strokeWidth={1.75}
    />
  );
}
