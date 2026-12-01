import type { ReactElement, ReactNode } from 'react';
import { Ends } from './ends.primitive';
import { HoverCard } from './hover-card.primitive';

/** A intensidade de um dia, do vazio ao mais cheio: um ponto apagado e, com algo, aceso e maior. */
const LEVELS = [
  'size-1 bg-line-strong',
  'size-1 bg-accent',
  'size-1.5 bg-accent',
  'size-2 bg-accent',
  'size-2.5 bg-accent',
] as const;

export type CalendarLevel = 0 | 1 | 2 | 3 | 4;

export interface CalendarDay {
  readonly key: string;
  readonly level: CalendarLevel;
  /** O dia e o que houve nele, para quem não o vê. */
  readonly label: string;
  /** O que aparece ao passar o mouse (ou com o foco). */
  readonly tip: ReactNode;
}

export interface CalendarProps {
  /** Os dias, do mais velho ao mais novo; o primeiro abre a primeira semana. */
  readonly days: readonly CalendarDay[];
  /** O nome do gráfico, para quem não o vê. */
  readonly label: string;
  /** O que fica embaixo, nas pontas (o primeiro e o último dia). */
  readonly start?: string | undefined;
  readonly end?: string | undefined;
}

/**
 * Um calendário de atividade: uma coluna por semana, um ponto por dia, aceso e maior quanto mais
 * houve nele. Passar o mouse ou focar um dia mostra o detalhe dele.
 */
export function Calendar({ days, label, start, end }: CalendarProps): ReactElement {
  return (
    <figure aria-label={label} className="flex flex-col gap-1.5">
      <span className="grid grid-flow-col grid-rows-7 gap-0.5">
        {days.map((day) => (
          <HoverCard content={day.tip} key={day.key} layout="row">
            <button
              aria-label={day.label}
              className="flex aspect-square w-full items-center justify-center rounded-sm outline-none hover:bg-line focus-visible:bg-line"
              type="button"
            >
              <span className={`rounded-full ${LEVELS[day.level]}`} />
            </button>
          </HoverCard>
        ))}
      </span>
      <Ends end={end} start={start} />
    </figure>
  );
}
