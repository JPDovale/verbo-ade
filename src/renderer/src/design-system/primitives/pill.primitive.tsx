import type { ReactElement } from 'react';

export interface PillProps {
  readonly label: string;
  /** Quantos itens o filtro deixa ver. */
  readonly count?: string | undefined;
  readonly pressed: boolean;
  readonly onPress: () => void;
}

/** Um filtro de um grupo em que só um vale, arredondado, com quantos ele mostra; o escolhido fica claro. */
export function Pill({ label, count, pressed, onPress }: PillProps): ReactElement {
  return (
    <button
      aria-label={count === undefined ? label : `${label} ${count}`}
      aria-pressed={pressed}
      className="flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-line-strong px-3 text-xs text-text transition hover:bg-surface aria-pressed:border-text aria-pressed:bg-text aria-pressed:text-canvas"
      onClick={onPress}
      type="button"
    >
      {label}
      {count !== undefined && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  );
}
