import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from './records.repository';

const folder = mkdtempSync(join(tmpdir(), 'verbo-metrics-records-'));
const url = 'https://github.com/ana/loja/pull/7';
const merged = {
  version: 1,
  pullRequest: url,
  kind: 'merged',
  at: '2026-11-28T00:00:00Z',
  evidence: url,
} as const;

afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('RecordsRepository', () => {
  test('[RECO1-BUS-U01] the same GitHub event from two writers yields the same file', () => {
    const records = new RecordsRepository(new FsAdapter('/'));
    records.append(folder, merged);
    records.append(folder, { ...merged, pullRequest: 'https://github.com/Ana/Loja/pull/7' });
    expect(readdirSync(join(folder, '.verbo/metrics/pull-requests/ana/loja/7'))).toStrictEqual([
      'merged-1795824000000-7.json',
    ]);
    expect(records.events(folder, url)).toStrictEqual({ ok: true, value: [merged] });
  });

  test('[RECO1-BUS-U02] a run recorded with the short ids of 5 to 7 December 2026 is still read', () => {
    const run = {
      version: 1,
      executionId: '2740cc6c',
      taskId: '2740cc6c',
      startedAt: '2026-12-07T17:45:14.516Z',
      finishedAt: '2026-12-07T17:57:01.417Z',
      elapsedMs: 706_901,
      calls: [
        {
          id: 1,
          parentId: null,
          agent: 'regulus',
          provider: 'claude-code',
          model: 'claude-opus-5-5',
          effort: 'high',
          startedAt: '2026-12-07T17:45:14.516Z',
          finishedAt: '2026-12-07T17:57:01.417Z',
          durationMs: 706_901,
          status: 'succeeded',
          turns: 1,
          measuredTurns: 1,
          tokens: { input: { total: 10, cacheRead: 5, cacheWrite: 2 }, output: 3 },
          evals: [],
        },
      ],
      pullRequests: [],
    };
    const runs = join(folder, '.verbo/metrics/runs/2026/12/07');
    mkdirSync(runs, { recursive: true });
    writeFileSync(join(runs, '2740cc6c.json'), JSON.stringify(run));
    const records = new RecordsRepository(new FsAdapter('/'));
    expect(records.runs(folder)).toStrictEqual({ ok: true, value: [run] });
  });
});
