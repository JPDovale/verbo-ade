import {
  Bot,
  CircleCheck,
  CircleX,
  Copy,
  LogIn,
  Minus,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Square,
  Trash,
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
  refresh: RefreshCw,
  test: Play,
  remove: Trash,
  ok: CircleCheck,
  error: CircleX,
} as const;

const SIZES = { small: 'size-3.5', medium: 'size-5' } as const;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  readonly name: IconName;
  readonly size?: keyof typeof SIZES;
}

/** Um ícone, decorativo (quem o usa dá o nome acessível). */
export function Icon({ name, size = 'medium' }: IconProps): ReactElement {
  const Drawing = ICONS[name];
  return <Drawing aria-hidden className={SIZES[size]} strokeWidth={1.75} />;
}
