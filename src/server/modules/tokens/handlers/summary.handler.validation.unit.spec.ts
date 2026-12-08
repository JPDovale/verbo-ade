import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { EntriesRepository } from '../repositories/entries.repository';
import { SummaryService } from '../services/summary.service';
import { SummaryHandler } from './summary.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O uso de um turno de hoje, gravado na pasta privada. */
function world(): SummaryHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tokens-summary-'));
  roots.push(dir);
  const entries = new EntriesRepository(new FsAdapter(dir));
  entries.append({
    at: '2026-11-26T10:00:00.000Z',
    connection: 'claude-casa',
    provider: 'claude-code',
    label: 'Casa',
    agent: null,
    model: 'claude-opus-5-5',
    project: null,
    tokens: { input: { total: 10, cacheRead: 0, cacheWrite: null }, output: 1 },
  });
  return new SummaryHandler(new SummaryService(entries, new FixedMock()));
}

describe('SummaryHandler (validation)', () => {
  test('[TKSUMH-VAL-U01] refuses a period outside 1 to 366 days and fields the contract does not know', async () => {
    const none = await dispatch(world(), { days: 0, timeZone: 'UTC' });
    expect(none.ok).toBe(false);
    expect(!none.ok && none.error.code).toBe('invalid-input');
    const extra = await dispatch(world(), { days: 7, timeZone: 'UTC', project: '/p' });
    expect(!extra.ok && extra.error.code).toBe('invalid-input');
  });
});
