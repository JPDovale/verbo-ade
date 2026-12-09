import type { ReactElement } from 'react';

export interface SwitchProps {
  /** O que se liga, para quem não vê (e na dica ao passar o mouse). */
  readonly label: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
  readonly disabled?: boolean;
}

/** Um interruptor: a trilha na cor de destaque com a bolinha à direita quando ligado. */
export function Switch({ label, on, onChange, disabled = false }: SwitchProps): ReactElement {
  return (
    <button
      aria-checked={on}
      aria-label={label}
      className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50 ${on ? 'justify-end bg-accent' : 'justify-start bg-line-strong'}`}
      disabled={disabled}
      onClick={() => onChange(!on)}
      role="switch"
      title={label}
      type="button"
    >
      <span className={`size-4 rounded-full ${on ? 'bg-on-accent' : 'bg-muted'}`} />
    </button>
  );
}
