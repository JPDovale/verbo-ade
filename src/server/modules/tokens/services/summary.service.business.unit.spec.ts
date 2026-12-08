import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TokensEntry } from '../../../../shared/schemas/tokens.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { EntriesRepository } from '../repositories/entries.repository';
import { SummaryService } from './summary.service';

/** Um registro de uso que responde o roteiro e anota os meses pedidos. */
class ScriptedEntries extends EntriesRepository {
  readonly asked: string[][] = [];

  constructor(private readonly answer: Result<TokensEntry[], AppError>) {
    super(new FsAdapter('/nenhum'));
  }

  override read(months: readonly string[]): Result<TokensEntry[], AppError> {
    this.asked.push([...months]);
    return this.answer;
  }
}

const NOW = '2026-12-08T12:00:00.000Z';

function entry(at: string, extra: Partial<TokensEntry> = {}): TokensEntry {
  return {
    at,
    connection: 'claude-casa',
    provider: 'claude-code',
    label: 'Casa',
    agent: 'dev',
    model: 'claude-opus-5-5',
    project: '/p/loja',
    tokens: { input: { total: 10, cacheRead: 4, cacheWrite: 1 }, output: 2 },
    ...extra,
  };
}

function world(entries: readonly TokensEntry[]) {
  const scripted = new ScriptedEntries(ok([...entries]));
  return { asked: scripted.asked, summary: new SummaryService(scripted, new FixedMock(NOW)) };
}

describe('SummaryService', () => {
  test('[TKSUMS-BUS-U01] adds the turns of each day in the asker’s time zone, with the empty days too', () => {
    const codex = { connection: 'codex-trabalho', provider: 'codex', label: 'Trabalho' } as const;
    const { asked, summary } = world([
      // 01:00 UTC do dia 8 ainda é dia 7 em São Paulo.
      entry('2026-12-08T01:00:00.000Z'),
      entry('2026-12-08T11:00:00.000Z', { ...codex, agent: null, model: 'gpt-6', project: null }),
      entry('2026-12-08T11:30:00.000Z'),
      // Fora do período.
      entry('2026-12-05T11:00:00.000Z'),
    ]);
    const answer = summary.execute(3, 'America/Sao_Paulo');
    expect(asked).toStrictEqual([['2026-12']]);
    const one = { input: 10, cacheRead: 4, cacheWrite: 1, output: 2 };
    const two = { input: 20, cacheRead: 8, cacheWrite: 2, output: 4 };
    expect(answer).toStrictEqual({
      ok: true,
      value: {
        total: { input: 30, cacheRead: 12, cacheWrite: 3, output: 6 },
        days: [
          { day: '2026-12-06', accounts: [] },
          { day: '2026-12-07', accounts: [{ key: 'claude-casa', label: 'Casa', tokens: one }] },
          {
            day: '2026-12-08',
            accounts: [
              { key: 'codex-trabalho', label: 'Trabalho', tokens: one },
              { key: 'claude-casa', label: 'Casa', tokens: one },
            ],
          },
        ],
        accounts: [
          { key: 'claude-casa', label: 'Casa', tokens: two, provider: 'claude-code' },
          { key: 'codex-trabalho', label: 'Trabalho', tokens: one, provider: 'codex' },
        ],
        agents: [
          { key: 'dev', label: 'dev', tokens: two },
          { key: '', label: '', tokens: one },
        ],
        models: [
          { key: 'claude-opus-5-5', label: 'claude-opus-5-5', tokens: two },
          { key: 'gpt-6', label: 'gpt-6', tokens: one },
        ],
        projects: [
          { key: '/p/loja', label: 'loja', tokens: two },
          { key: '', label: '', tokens: one },
        ],
      },
    });
  });

  test('[TKSUMS-BUS-U02] a period across months reads every month it touches', () => {
    const { asked, summary } = world([]);
    summary.execute(30, 'UTC');
    expect(asked).toStrictEqual([['2026-11', '2026-12']]);
  });

  test('[TKSUMS-BUS-U03] an unknown time zone, or a read that fails, is an error', () => {
    expect(world([]).summary.execute(7, 'Marte/Olimpo')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-time-zone', message: 'Fuso desconhecido: Marte/Olimpo.' },
    });
    const broken = fail({ code: 'io-failed', message: 'sem permissão' });
    const faulty = new SummaryService(new ScriptedEntries(broken), new FixedMock(NOW));
    expect(faulty.execute(7, 'UTC')).toStrictEqual(broken);
  });
});
