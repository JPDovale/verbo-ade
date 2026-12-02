import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

export interface CheckboxProps {
  /** Se está marcada. */
  readonly checked: boolean;
  /** O que marcar quer dizer, para quem não a vê (e na dica ao passar o mouse). */
  readonly label: string;
  /** Pede o estado novo (o contrário do de agora). */
  readonly onChange: (checked: boolean) => void;
}

/**
 * Uma caixa de seleção pequena, que cabe numa linha de lista: a caixa do navegador, escondida, e o
 * desenho no lugar dela; marcada, cheia na cor de destaque.
 */
export function Checkbox({ checked, label, onChange }: CheckboxProps): ReactElement {
  const look = checked
    ? 'border-accent bg-accent text-chrome'
    : 'border-line-strong text-transparent hover:border-faint';
  return (
    <label
      className={`relative flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors has-focus-visible:outline ${look}`}
      title={label}
    >
      <input
        aria-label={label}
        checked={checked}
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <Icon name="ok" size="tiny" />
    </label>
  );
}
