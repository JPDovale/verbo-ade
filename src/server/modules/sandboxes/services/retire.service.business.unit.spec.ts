import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { DiscardService } from './discard.service';
import { RemoveService } from './remove.service';
import { RetireService } from './retire.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-retire-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório, um registro dado (uma cópia, sem a pasta do docker à parte) e a exclusão ligada. */
function world(fields: Partial<SandboxRecord> = {}) {
  const repo = folder();
  const git = new FixedMock([repo]);
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca',
    project: repo,
    name: 'Busca',
    path: `${repo}/copias/busca`,
    from: 'main',
    branch: 'verbo/busca',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-28T10:00:00.000Z',
    ...fields,
  };
  records.put(record);
  const runs = new RunsRepository();
  const docker = new RecordedDocker();
  const stop = new StopService(records, runs, new ViewService(runs), docker);
  const discard = new DiscardService(git, new FsAdapter(folder()), docker);
  const remove = new RemoveService(records, runs, discard, stop);
  return { git, records, record, docker, retire: new RetireService(records, git, remove) };
}

describe('RetireService', () => {
  test('[SBRETI-BUS-U01] a copy with nothing to lose is removed, checked against the base it came from', async () => {
    const { git, records, retire } = world();
    expect(await retire.execute('busca')).toStrictEqual({ ok: true, value: 'busca' });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(git.bases).toStrictEqual(['main']);
  });

  test('[SBRETI-BUS-U02] changes without commit refuse it before anything is stopped or removed', async () => {
    const { git, records, record, docker, retire } = world();
    git.pending.set(record.path, { changed: 2, unpushed: 1 });
    expect(await retire.execute('busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'uncommitted-work',
        message:
          'A worktree tem 2 arquivo(s) com mudança sem commit: faça o commit ou descarte antes de apagar.',
      },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [record] });
    expect(docker.downed).toStrictEqual([]);
  });

  test('[SBRETI-BUS-U03] commits that were not pushed refuse it; a copy of its own branch has no base to discount', async () => {
    const { git, record, retire } = world({ from: 'verbo/busca' });
    git.pending.set(record.path, { changed: 0, unpushed: 3 });
    expect(await retire.execute('busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'unpushed-work',
        message: 'A worktree tem 3 commit(s) que não foram enviados: faça o push antes de apagar.',
      },
    });
    expect(git.bases).toStrictEqual([null]);
  });

  test('[SBRETI-BUS-U04] a sandbox in the folder of whoever called keeps the folder, so nothing is checked', async () => {
    const { git, retire } = world({ sidecar: join(folder(), 'busca.docker') });
    expect(await retire.execute('busca')).toStrictEqual({ ok: true, value: 'busca' });
    expect(git.bases).toStrictEqual([]);
  });

  test('[SBRETI-BUS-U05] an unknown sandbox, or a folder git does not know, comes back as the error', async () => {
    const unknown = world();
    expect(await unknown.retire.execute('fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox fantasma não existe.' },
    });
    const outside = world({ path: '/nao/e/repo' });
    expect(await outside.retire.execute('busca')).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: '/nao/e/repo não está num repositório git.' },
    });
  });
});
