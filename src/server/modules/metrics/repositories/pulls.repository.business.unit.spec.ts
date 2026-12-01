import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { PullsRepository } from './pulls.repository';

const home = mkdtempSync(join(tmpdir(), 'verbo-chat-pulls-'));
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('PullsRepository', () => {
  test('[PULL0-BUS-U01] remembers the PR across restart without downgrading its opening attribution', () => {
    const files = new FsAdapter(home);
    const repo = new PullsRepository(files);
    const link = {
      chat: 'sala',
      project: '/loja',
      url: 'https://github.com/ana/loja/pull/7',
      openedByAgent: true,
    };
    repo.add({ ...link, url: 'https://github.com/Ana/Loja/pull/7' });
    repo.add({ ...link, openedByAgent: false });
    const restored = new PullsRepository(files);
    expect(restored.list()).toStrictEqual({ ok: true, value: [link] });
    expect(restored.forProject('/loja')).toStrictEqual([link.url]);
    expect(restored.forProject('/outro')).toStrictEqual([]);
  });
});
