/** Uma data do calendário. */
export interface Civil {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const DAY = 86_400_000;

/** Dois dígitos, com zero à esquerda. */
function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0');
}

/** A data de um dia contado desde 1970-01-01 (o algoritmo de Howard Hinnant, sem `Date`). */
export function civilOf(days: number): Civil {
  const shifted = days + 719_468;
  const era = Math.floor(shifted / 146_097);
  const dayOfEra = shifted - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthIndex = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthIndex + 2) / 5) + 1;
  const month = monthIndex < 10 ? monthIndex + 3 : monthIndex - 9;
  return { year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

/** Um instante (em ms desde 1970, UTC) em ISO 8601, como o relógio do servidor escreve (sem `Date`). */
export function isoOf(instant: number): string {
  const days = Math.floor(instant / DAY);
  const { year, month, day } = civilOf(days);
  const rest = instant - days * DAY;
  const time = [Math.floor(rest / 3_600_000), Math.floor((rest % 3_600_000) / 60_000)];
  const seconds = pad(Math.floor((rest % 60_000) / 1000));
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}T${time.map((part) => pad(part)).join(':')}:${seconds}.${pad(rest % 1000, 3)}Z`;
}
