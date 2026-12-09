import type { ReactElement } from 'react';

/** Um número grande num cartão, com o nome embaixo (quantos rodam, quantos esperam). */
export function Stat({
  label,
  value,
  accent = false,
}: {
  readonly label: string;
  readonly value: string;
  /** Na cor de destaque (o que está rodando agora). */
  readonly accent?: boolean;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-line p-3">
      <span className={`text-2xl font-medium tabular-nums ${accent ? 'text-accent' : 'text-text'}`}>
        {value}
      </span>
      <span className="truncate text-xs text-muted">{label}</span>
    </div>
  );
}
