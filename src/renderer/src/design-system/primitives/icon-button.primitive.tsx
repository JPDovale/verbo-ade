import type { ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

const TONES = {
  default: 'text-faint hover:bg-line hover:text-text',
  /** Dentro de uma linha que já acende no hover (o cabeçalho de um grupo da barra). */
  raised: 'text-faint hover:bg-line-strong hover:text-text',
  danger: 'text-faint hover:bg-danger hover:text-canvas',
  /** Uma boa notícia que pede um clique (a atualização pronta, na barra de título). */
  positive: 'text-positive hover:bg-line',
  /** A ação principal de uma caixa (enviar a mensagem). */
  accent: 'bg-accent text-chrome hover:brightness-110',
} as const;
const SHAPES = {
  /** Um botão quadrado grande. */
  square: 'size-10 rounded-xl',
  /** A barra de atividades: discreto, um embaixo do outro. */
  rail: 'size-8 rounded-lg',
  /** Os controles da janela: pequenos e juntos, no canto da barra de título. */
  window: 'size-7 rounded-md',
  /** As ações de uma linha (testar, remover). */
  small: 'size-8 rounded-md',
  /** As ações do cabeçalho de uma janela (maximizar, fechar, apagar). */
  tiny: 'size-6 rounded-md',
  /** As ações de uma caixa de escrita (gravar, parar, enviar): discretas ao lado do texto. */
  field: 'size-7 rounded-md',
} as const;
const ICON_SIZES = {
  square: 'medium',
  rail: 'small',
  window: 'tiny',
  small: 'small',
  tiny: 'tiny',
  field: 'tiny',
} as const;

export interface IconButtonProps {
  readonly icon: IconName;
  /** O que o botão faz, para quem não vê o ícone (e na dica ao passar o mouse). */
  readonly label: string;
  readonly onPress: () => void;
  readonly active?: boolean;
  readonly tone?: keyof typeof TONES;
  readonly shape?: keyof typeof SHAPES;
  readonly disabled?: boolean;
}

/** Um botão só com ícone: as seções da barra de atividades, os controles da janela, as ações. */
export function IconButton({
  icon,
  label,
  onPress,
  active = false,
  tone = 'default',
  shape = 'square',
  disabled = false,
}: IconButtonProps): ReactElement {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      className={`no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 ${SHAPES[shape]} ${active ? 'bg-line text-text' : TONES[tone]}`}
      disabled={disabled}
      onClick={onPress}
      title={label}
      type="button"
    >
      <Icon name={icon} size={ICON_SIZES[shape]} />
    </button>
  );
}
