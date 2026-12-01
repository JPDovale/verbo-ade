import type { ReactElement } from 'react';

export interface EndsProps {
  readonly start?: string | undefined;
  readonly end?: string | undefined;
}

/** As pontas do eixo de um gráfico, embaixo dele (a primeira e a última data); sem nenhuma, nada. */
export function Ends({ start, end }: EndsProps): ReactElement | null {
  if (start === undefined && end === undefined) return null;
  return (
    <span className="flex justify-between gap-2 text-tiny text-faint">
      <span>{start}</span>
      <span>{end}</span>
    </span>
  );
}
