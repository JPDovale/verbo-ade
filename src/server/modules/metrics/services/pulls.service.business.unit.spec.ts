import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { PullsRepository } from '../repositories/pulls.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { PullsService } from './pulls.service';

const root = mkdtempSync(join(tmpdir(), 'verbo-visible-pulls-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('PullsService', () => {
  test('[PULL1-BUS-U01] an in-progress chat exposes the link immediately and picks up its merge', () => {
    const links = new PullsRepository(new FsAdapter(join(root, 'private')));
    const records = new RecordsRepository(new FsAdapter('/'));
    const project = join(root, 'project');
    const url = 'https://github.com/ana/loja/pull/7';
    const link = { chat: 'sala', project, url, openedByAgent: true };
    const service = new PullsService(links, records);
    links.add(link);
    expect(service.execute()).toStrictEqual({
      ok: true,
      value: { pulls: [{ ...link, verdict: 'open', events: [] }] },
    });
    const merged = {
      version: 1,
      pullRequest: url,
      at: '2026-11-29T00:00:00Z',
      kind: 'merged',
      evidence: url,
    } as const;
    records.append(project, merged);
    expect(service.execute()).toStrictEqual({
      ok: true,
      value: { pulls: [{ ...link, verdict: 'observing', events: [merged] }] },
    });
  });
});
