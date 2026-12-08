import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type {
  TokenCount,
  TokensEntry,
  TokensSlice,
  TokensSummary,
} from '../../../../shared/schemas/tokens.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { EntriesRepository } from '../repositories/entries.repository';

const DAY_MS = 86_400_000;

const zero = (): TokenCount => ({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 });

/** Os tokens de um turno somados aos de antes. */
function plus(count: TokenCount, { tokens }: TokensEntry): TokenCount {
  return {
    input: count.input + tokens.input.total,
    cacheRead: count.cacheRead + tokens.input.cacheRead,
    cacheWrite: count.cacheWrite + (tokens.input.cacheWrite ?? 0),
    output: count.output + tokens.output,
  };
}

/** O tamanho de uma soma, para ordenar as fatias: tudo o que entrou e saiu. */
function sizeOf({ input, output }: TokenCount): number {
  return input + output;
}

/** As fatias de uma chave, da que mais gastou à que menos (o rótulo é o do turno mais novo). */
function slices(
  entries: readonly TokensEntry[],
  keyOf: (entry: TokensEntry) => { key: string; label: string },
): TokensSlice[] {
  const sums = new Map<string, TokensSlice>();
  for (const entry of entries) {
    const { key, label } = keyOf(entry);
    const known = sums.get(key);
    sums.set(key, { key, label, tokens: plus(known?.tokens ?? zero(), entry) });
  }
  return [...sums.values()].toSorted((one, other) => sizeOf(other.tokens) - sizeOf(one.tokens));
}

/** O nome de uma pasta: o último pedaço do caminho. */
function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

/** O dia (`AAAA-MM-DD`) de um instante no fuso dado. */
function dayIn(format: Intl.DateTimeFormat, instant: number): string {
  return format.format(instant);
}

/** O formato de dia em UTC, para contar dias sem fuso. */
const UTC_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'UTC',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** O dia `step` dias depois (antes, com `step` negativo) de um `AAAA-MM-DD`. */
function shifted(day: string, step: number): string {
  return dayIn(UTC_DAY, Date.parse(`${day}T00:00:00.000Z`) + step * DAY_MS);
}

/** A conta de um turno, como fatia. */
function accountOf(entry: TokensEntry): { key: string; label: string } {
  return { key: entry.connection, label: entry.label };
}

/**
 * O uso de tokens desta máquina nos últimos dias, no fuso de quem pede: cada dia com o total de cada
 * conta (os dias sem uso também, vazios) e as fatias por conta, agente, modelo e projeto.
 */
export class SummaryService {
  constructor(
    private readonly entries: EntriesRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(days: number, timeZone: string): Result<TokensSummary, AppError> {
    const format = formatIn(timeZone);
    if (format === null)
      return fail({ code: 'invalid-time-zone', message: `Fuso desconhecido: ${timeZone}.` });
    const now = this.clock.now();
    if (!now.ok) return now;
    const today = dayIn(format, Date.parse(now.value));
    const range = Array.from({ length: days }, (_, index) => shifted(today, index - days + 1));
    // Um dia no fuso pode cair no mês anterior ou no seguinte em UTC: lê também as pontas.
    const edges = [shifted(range[0] ?? today, -1), ...range, shifted(today, 1)];
    const months = [...new Set(edges.map((day) => day.slice(0, 7)))];
    const read = this.entries.read(months);
    if (!read.ok) return read;
    const wanted = new Set(range);
    const inRange = read.value
      .map((entry) => ({ entry, day: dayIn(format, Date.parse(entry.at)) }))
      .filter(({ day }) => wanted.has(day));
    const used = inRange.map(({ entry }) => entry);
    const providers = new Map(used.map((entry) => [entry.connection, entry.provider]));
    return ok({
      total: used.reduce(plus, zero()),
      days: range.map((day) => ({
        day,
        accounts: slices(
          inRange.filter((one) => one.day === day).map(({ entry }) => entry),
          accountOf,
        ),
      })),
      accounts: slices(used, accountOf).flatMap((slice) => {
        const provider = providers.get(slice.key);
        return provider === undefined ? [] : [{ ...slice, provider }];
      }),
      agents: slices(used, (entry) => ({ key: entry.agent ?? '', label: entry.agent ?? '' })),
      models: slices(used, (entry) => ({ key: entry.model ?? '', label: entry.model ?? '' })),
      projects: slices(used, (entry) => ({
        key: entry.project ?? '',
        label: entry.project === null ? '' : baseName(entry.project),
      })),
    });
  }
}

/** O formato de dia (`AAAA-MM-DD`) no fuso dado; `null` para um fuso que não existe. */
function formatIn(timeZone: string): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return null;
  }
}
