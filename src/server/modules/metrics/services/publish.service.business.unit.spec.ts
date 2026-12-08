import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { PublishService } from './publish.service';

const root = mkdtempSync(join(tmpdir(), 'verbo-publish-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));
const MESSAGE = 'chore(metrics): atualiza as métricas coletadas';
const OFFLINE = { code: 'git-base-sync-failed', message: 'O origin não respondeu a tempo.' };

/** O projeto com a base dada no `verbo.yaml`, num repositório na branch `current`. */
function publishing(base?: string, current: string | null = 'main') {
  const project = join(root, 'loja');
  new ManifestsRepository(new FsAdapter('/')).write(project, {
    name: 'Loja',
    version: 1,
    ...(base === undefined ? {} : { base }),
  });
  const git = new FixedMock([project], 'Ana', { all: ['develop', 'main'], current });
  const branches = new BranchesService(git, new ManifestsRepository(new FsAdapter('/')));
  const publish = new PublishService(git, branches, new ScriptedMock('2026-12-08T00:00:00Z', []));
  return { project, git, publish };
}

describe('PublishService', () => {
  test('[PUBL-BUS-U01] the changed metrics become a commit on the base, which goes to the origin', async () => {
    const { project, git, publish } = publishing('main');
    git.changed.add(project);
    expect(await publish.execute(project)).toStrictEqual({
      ok: true,
      value: { commit: 'commit-1', waiting: null, synced: false },
    });
    expect(git.commits).toStrictEqual([
      { folder: project, paths: ['.verbo/metrics'], message: MESSAGE },
    ]);
    expect(git.syncs).toStrictEqual([{ folder: project, base: 'main' }]);
  });

  test('[PUBL-BUS-U02] without a change there is no commit and nothing goes to the origin', async () => {
    const { project, git, publish } = publishing();
    expect(await publish.execute(project)).toStrictEqual({
      ok: true,
      value: { commit: null, waiting: null, synced: false },
    });
    expect(git.commits).toStrictEqual([]);
    expect(git.syncs).toStrictEqual([]);
  });

  test('[PUBL-BUS-U03] with the root on another branch the metrics wait for the base, without a commit', async () => {
    const { project, git, publish } = publishing('origin/develop');
    git.changed.add(project);
    expect(await publish.execute(project)).toStrictEqual({
      ok: true,
      value: { commit: null, waiting: 'develop', synced: false },
    });
    expect(git.commits).toStrictEqual([]);
    expect(git.syncs).toStrictEqual([]);
  });

  test('[PUBL-BUS-U04] a push that failed stays owed and goes in the next publication, even without a new commit', async () => {
    const { project, git, publish } = publishing('main');
    git.changed.add(project);
    git.syncError = OFFLINE;
    expect(await publish.execute(project)).toStrictEqual({ ok: false, error: OFFLINE });
    git.syncError = undefined;
    expect((await publish.execute(project)).ok).toBe(true);
    expect(await publish.execute(project)).toStrictEqual({
      ok: true,
      value: { commit: null, waiting: null, synced: false },
    });
    expect(git.commits).toHaveLength(1);
    expect(git.syncs).toHaveLength(2);
  });

  test('[PUBL-BUS-U05] the writes asked together go in a single publication', async () => {
    const { project, git, publish } = publishing('main');
    git.changed.add(project);
    const first = publish.execute(project);
    const second = publish.execute(project);
    expect(second).toBe(first);
    expect((await first).ok).toBe(true);
    git.changed.add(project);
    expect(await publish.execute(project)).toStrictEqual({
      ok: true,
      value: { commit: 'commit-2', waiting: null, synced: false },
    });
    expect(git.commits).toHaveLength(2);
  });
});
