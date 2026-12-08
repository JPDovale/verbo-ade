import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { tokensContract } from '../../../../shared/contracts/tokens.contract';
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

describe('SummaryHandler (contract)', () => {
  test('[TKSUMH-CTR-U01] serves the summary operation of the tokens contract', () => {
    expect(world().contract).toBe(tokensContract.summary);
  });

  test('[TKSUMH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(world(), { days: 1, timeZone: 'UTC' });
    const tokens = { input: 10, cacheRead: 0, cacheWrite: 0, output: 1 };
    const casa = { key: 'claude-casa', label: 'Casa', tokens };
    expect(answer).toStrictEqual({
      ok: true,
      value: {
        total: tokens,
        days: [{ day: '2026-11-26', accounts: [casa] }],
        accounts: [{ ...casa, provider: 'claude-code' }],
        agents: [{ key: '', label: '', tokens }],
        models: [{ key: 'claude-opus-5-5', label: 'claude-opus-5-5', tokens }],
        projects: [{ key: '', label: '', tokens }],
      },
    });
  });
});
