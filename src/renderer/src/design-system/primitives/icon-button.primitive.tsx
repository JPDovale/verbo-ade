import type { ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

const TONES = {
  default: 'text-muted hover:bg-surface-raised hover:text-text',
  danger: 'text-muted hover:bg-danger hover:text-text',
} as const;
const SHAPES = {
  square: 'size-10 rounded-md',
  window: 'h-9 w-11',
} as const;

export interface IconButtonProps {
  readonly icon: IconName;
  /** O que o botão faz, para quem não vê o ícone (e na dica ao passar o mouse). */
  readonly label: string;
  readonly onPress: () => void;
  readonly active?: boolean;
  readonly tone?: keyof typeof TONES;
  readonly shape?: keyof typeof SHAPES;
}

/** Um botão só com ícone: as seções da barra de atividades, os controles da janela. */
export function IconButton({
  icon,
  label,
  onPress,
  active = false,
  tone = 'default',
  shape = 'square',
}: IconButtonProps): ReactElement {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      className={`no-drag flex items-center justify-center transition-colors ${SHAPES[shape]} ${active ? 'bg-surface-raised text-text' : TONES[tone]}`}
      onClick={onPress}
      title={label}
      type="button"
    >
      <Icon name={icon} />
    </button>
  );
}
