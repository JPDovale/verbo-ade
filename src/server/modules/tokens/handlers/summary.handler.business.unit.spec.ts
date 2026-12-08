import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('SummaryHandler', () => {
  test('[TKSUMH-BUS-U01] answers the usage of the last days through the service', async () => {
    const answer = await world().handle({ days: 1, timeZone: 'UTC' });
    expect(answer.ok && answer.value.total).toStrictEqual({
      input: 10,
      cacheRead: 0,
      cacheWrite: 0,
      output: 1,
    });
  });
});
