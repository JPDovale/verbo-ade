import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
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
});
