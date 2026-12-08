import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TokensEntry } from '../../../../shared/schemas/tokens.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { EntriesRepository } from './entries.repository';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tokens-'));
  roots.push(dir);
  return dir;
}

function entry(at: string, output = 3): TokensEntry {
  return {
    at,
    connection: 'claude-casa',
    provider: 'claude-code',
    label: 'Casa',
    agent: 'dev',
    model: 'claude-opus-5-5',
    project: '/p/loja',
    tokens: { input: { total: 10, cacheRead: 4, cacheWrite: null }, output },
  };
}

describe('EntriesRepository', () => {
  test('[TKENTR-BUS-U01] each turn is a line of its month in the private folder, and every write is announced', () => {
    const dir = root();
    const transport = new RecordedMock();
    const entries = new EntriesRepository(new FsAdapter(dir), transport);
    entries.append(entry('2026-11-30T23:00:00.000Z'));
    entries.append(entry('2026-12-01T01:00:00.000Z'));
    entries.append(entry('2026-12-02T01:00:00.000Z', 7));
    expect(
      readFileSync(join(dir, 'usage/tokens/2026-12.jsonl'), 'utf8').trim().split('\n'),
    ).toHaveLength(2);
    expect(entries.read(['2026-11', '2026-12'])).toStrictEqual({
      ok: true,
      value: [
        entry('2026-11-30T23:00:00.000Z'),
        entry('2026-12-01T01:00:00.000Z'),
        entry('2026-12-02T01:00:00.000Z', 7),
      ],
    });
    expect(transport.published).toStrictEqual([
      { name: 'tokens:changed', data: {} },
      { name: 'tokens:changed', data: {} },
      { name: 'tokens:changed', data: {} },
    ]);
  });

  test('[TKENTR-BUS-U02] a month without a file is empty, and a broken line is skipped without losing the rest', () => {
    const dir = root();
    const entries = new EntriesRepository(new FsAdapter(dir));
    entries.append(entry('2026-12-01T01:00:00.000Z'));
    const path = join(dir, 'usage/tokens/2026-12.jsonl');
    writeFileSync(path, `${readFileSync(path, 'utf8')}{"at":"cortad\n{"outra":1}\n`);
    entries.append(entry('2026-12-02T01:00:00.000Z'));
    expect(entries.read(['2026-10', '2026-12'])).toStrictEqual({
      ok: true,
      value: [entry('2026-12-01T01:00:00.000Z'), entry('2026-12-02T01:00:00.000Z')],
    });
  });
});
