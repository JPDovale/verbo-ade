import { civilOf, type Civil } from './calendar';
import type { AppError } from './error';
import { fail, ok, type Result } from './result';

/**
 * Uma expressão cron de cinco campos (minuto, hora, dia do mês, mês, dia da semana) já entendida:
 * os valores que cada campo aceita, em ordem.
 */
export interface Cron {
  readonly minutes: readonly number[];
  readonly hours: readonly number[];
  readonly days: readonly number[];
  readonly months: readonly number[];
  /** De 0 (domingo) a 6; o 7 também é domingo e vira 0. */
  readonly weekdays: readonly number[];
  /** Se o dia do mês foi restrito (não é `*`). */
  readonly daysLimited: boolean;
  /** Se o dia da semana foi restrito (não é `*`). */
  readonly weekdaysLimited: boolean;
}

/** Um campo da expressão: o nome com o artigo (para os erros), a faixa e os nomes que ele aceita no lugar dos números. */
interface Field {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly names?: readonly string[];
}

const FIELDS: readonly Field[] = [
  { name: 'O minuto', min: 0, max: 59 },
  { name: 'A hora', min: 0, max: 23 },
  { name: 'O dia do mês', min: 1, max: 31 },
  {
    name: 'O mês',
    min: 1,
    max: 12,
    names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  },
  {
    name: 'O dia da semana',
    min: 0,
    max: 7,
    names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  },
];

/** Os atalhos de sempre do cron. */
const MACROS: Readonly<Record<string, string>> = {
  '@hourly': '0 * * * *',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@weekly': '0 0 * * 0',
  '@monthly': '0 0 1 * *',
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Até onde a busca vai, em dias: oito anos cobrem um 29 de fevereiro numa segunda-feira. */
const HORIZON = 366 * 8;

function invalid(message: string): AppError {
  return { code: 'invalid-cron', message };
}

/** Um valor de um campo: um número, ou um dos nomes dele (`mon`, `jan`). */
function valueOf(text: string, field: Field): number | undefined {
  if (/^\d+$/.test(text)) return Number(text);
  const index = field.names?.indexOf(text.toLowerCase()) ?? -1;
  return index < 0 ? undefined : field.min + index;
}

/** A faixa de uma parte (`*`, `a-b` ou `a`; com passo, `a` vai até o fim). */
function rangeOf(
  text: string,
  field: Field,
  stepped: boolean,
): readonly [number, number] | undefined {
  if (text === '*') return [field.min, field.max];
  const [from, to, extra] = text.split('-');
  if (extra !== undefined || from === undefined) return undefined;
  const low = valueOf(from, field);
  if (low === undefined) return undefined;
  if (to !== undefined) {
    const high = valueOf(to, field);
    return high === undefined ? undefined : [low, high];
  }
  return [low, stepped ? field.max : low];
}

/** O passo de uma parte (o número depois da barra; sem barra, 1); 0 se ele não é um número. */
function stepOf(step: string | undefined): number {
  if (step === undefined) return 1;
  return /^\d+$/.test(step) ? Number(step) : 0;
}

/** Os valores de uma parte de um campo: um passo, uma faixa, nomes ou um número (`1-5`, `mon-fri`, `30`). */
function partOf(part: string, field: Field): Result<readonly number[], AppError> {
  const [range = '', step, extra] = part.split('/');
  const every = stepOf(step);
  const bounds = rangeOf(range, field, step !== undefined);
  if (extra !== undefined || every < 1 || bounds === undefined)
    return fail(invalid(`${field.name} "${part}" não é um valor do cron.`));
  const [low, high] = bounds;
  if (low < field.min || high > field.max || low > high)
    return fail(invalid(`${field.name} "${part}" sai da faixa de ${field.min} a ${field.max}.`));
  const values: number[] = [];
  for (let value = low; value <= high; value += every) values.push(value);
  return ok(values);
}

/** Os valores de um campo, sem repetir e em ordem. */
function fieldOf(text: string, field: Field): Result<readonly number[], AppError> {
  const values = new Set<number>();
  for (const part of text.split(',')) {
    const parsed = partOf(part, field);
    if (!parsed.ok) return parsed;
    // No dia da semana, o 7 também é domingo.
    parsed.value.forEach((value) => values.add(field.max === 7 && value === 7 ? 0 : value));
  }
  return ok([...values].toSorted((a, b) => a - b));
}

/** Os valores de cada um dos cinco campos, na ordem. */
function fieldsOf(fields: readonly string[]): Result<readonly (readonly number[])[], AppError> {
  const parsed: (readonly number[])[] = [];
  for (const [index, field] of FIELDS.entries()) {
    const values = fieldOf(fields[index] ?? '', field);
    if (!values.ok) return values;
    parsed.push(values.value);
  }
  return ok(parsed);
}

/** Entende uma expressão de cinco campos (ou um atalho, como `@daily`). */
export function parseCron(expression: string): Result<Cron, AppError> {
  const text = expression.trim();
  const fields = (MACROS[text.toLowerCase()] ?? text).split(/\s+/);
  if (fields.length !== FIELDS.length)
    return fail(
      invalid(
        'Use os cinco campos do cron: minuto, hora, dia do mês, mês e dia da semana (ex.: "0 9 * * 1-5").',
      ),
    );
  const parsed = fieldsOf(fields);
  if (!parsed.ok) return parsed;
  const [minutes = [], hours = [], days = [], months = [], weekdays = []] = parsed.value;
  return ok({
    minutes,
    hours,
    days,
    months,
    weekdays,
    daysLimited: fields[2] !== '*',
    weekdaysLimited: fields[4] !== '*',
  });
}

/** Se o fuso é um que o sistema conhece (um nome da IANA, como `America/Sao_Paulo`). */
export function validTimezone(timezone: string): boolean {
  try {
    return (
      new Intl.DateTimeFormat('en-US', { timeZone: timezone }).resolvedOptions().timeZone !== ''
    );
  } catch {
    return false;
  }
}

/** A hora de parede num fuso: a data e a hora com os minutos. */
interface Wall extends Civil {
  readonly hour: number;
  readonly minute: number;
}

function daysOf({ year, month, day }: Civil): number {
  return Date.UTC(year, month - 1, day) / DAY;
}

/** O dia da semana (0 é domingo) de um dia contado desde 1970-01-01, que foi uma quinta. */
function weekdayOf(days: number): number {
  return (((days + 4) % 7) + 7) % 7;
}

/** O relógio de parede de um fuso: de um instante, a data e a hora ali. */
function clockOf(timezone: string): (instant: number) => Wall {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
  return (instant) => {
    const parts = format.formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes): number =>
      Number(parts.find((found) => found.type === type)?.value ?? 0);
    return {
      year: part('year'),
      month: part('month'),
      day: part('day'),
      hour: part('hour'),
      minute: part('minute'),
    };
  };
}

/**
 * O instante de uma hora de parede no fuso. Na hora repetida do fim do horário de verão, a primeira;
 * na que some no começo dele, logo depois do salto (02:30 vira 03:30), como no cron.
 */
function instantOf(wall: Wall, clock: (instant: number) => Wall): number {
  const guess = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  const localOf = (instant: number): number => {
    const seen = clock(instant);
    return Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
  };
  const offset = (instant: number): number =>
    localOf(instant) - Math.floor(instant / MINUTE) * MINUTE;
  const before = guess - offset(guess);
  const settled = guess - offset(before);
  return localOf(settled) === guess ? settled : before;
}

/** Se o dia serve: o mês, e o dia do mês ou o da semana (os dois restritos, basta um, como no cron). */
function dayMatches(cron: Cron, date: Civil, weekday: number): boolean {
  if (!cron.months.includes(date.month)) return false;
  const day = cron.days.includes(date.day);
  const week = cron.weekdays.includes(weekday);
  if (cron.daysLimited && cron.weekdaysLimited) return day || week;
  return day && week;
}

/** Por onde a busca anda: o instante de partida, a direção e o relógio do fuso. */
interface Walk {
  readonly from: number;
  readonly forward: boolean;
  readonly clock: (instant: number) => Wall;
}

/** Os valores na ordem da busca: crescentes para a frente, decrescentes para trás. */
function ordered(values: readonly number[], walk: Walk): readonly number[] {
  return walk.forward ? values : values.toReversed();
}

/** Se o minuto do dia de partida fica antes da partida, na direção da busca (e nem conta). */
function behind(key: number, startKey: number | null, walk: Walk): boolean {
  if (startKey === null) return false;
  return walk.forward ? key < startKey : key > startKey;
}

/** Se o instante é o que a busca procura: depois de `from`, ou até ele, para trás. */
function reached(at: number, walk: Walk): boolean {
  return walk.forward ? at > walk.from : at <= walk.from;
}

/**
 * O horário do dia que a busca procura: o primeiro depois de `from` (para a frente) ou o último até
 * ele (para trás). No dia de partida, os minutos antes (ou depois) da hora de partida nem contam.
 */
function slotOn(cron: Cron, date: Civil, walk: Walk, startKey: number | null): number | null {
  for (const hour of ordered(cron.hours, walk))
    for (const minute of ordered(cron.minutes, walk)) {
      const at = behind(hour * 60 + minute, startKey, walk)
        ? null
        : instantOf({ ...date, hour, minute }, walk.clock);
      if (at !== null && reached(at, walk)) return at;
    }
  return null;
}

/**
 * A busca dia a dia, para a frente (o primeiro horário depois de `from`) ou para trás (o último até
 * `from`), em minutos inteiros na hora de parede do fuso.
 */
function search(cron: Cron, from: number, timezone: string, forward: boolean): number | null {
  const walk: Walk = { from, forward, clock: clockOf(timezone) };
  const start = walk.clock(from);
  const first = daysOf(start);
  for (let offset = 0; offset <= HORIZON; offset++) {
    const days = first + (forward ? offset : -offset);
    const date = civilOf(days);
    const startKey = offset === 0 ? start.hour * 60 + start.minute : null;
    const at = dayMatches(cron, date, weekdayOf(days)) ? slotOn(cron, date, walk, startKey) : null;
    if (at !== null) return at;
  }
  return null;
}

/** O primeiro horário da expressão depois do instante (em ms), no fuso; `null` se não há nenhum. */
export function nextRun(cron: Cron, after: number, timezone: string): number | null {
  return search(cron, after, timezone, true);
}

/** O último horário da expressão até o instante (em ms, inclusive), no fuso; `null` se não há. */
export function lastRun(cron: Cron, atOrBefore: number, timezone: string): number | null {
  return search(cron, atOrBefore, timezone, false);
}
