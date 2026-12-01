import { useState } from 'react';

export interface Today {
  /** O instante em que o componente montou. */
  readonly at: number;
  /** O dia da semana dele no fuso da máquina (0 é domingo). */
  readonly weekday: number;
  /** A meia-noite do domingo desta semana, no fuso da máquina. */
  readonly week: number;
}

/** Hoje, lido uma vez quando o componente monta (o render só transforma o que já foi lido). */
export function useToday(): Today {
  const [today] = useState<Today>(() => {
    const now = new Date();
    const week = new Date(now);
    week.setHours(0, 0, 0, 0);
    week.setDate(week.getDate() - now.getDay());
    return { at: now.getTime(), weekday: now.getDay(), week: week.getTime() };
  });
  return today;
}
