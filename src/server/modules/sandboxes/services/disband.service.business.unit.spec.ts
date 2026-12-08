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
import { DisbandService } from './disband.service';
import { DiscardService } from './discard.service';
import { RemoveService } from './remove.service';
import { RetireService } from './retire.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-disband-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Um repositório, a cópia de uma tarefa do principal e a de uma pasta do contexto que a acompanha
 * (sem a pasta do docker à parte), e a exclusão ligada.
 */
function world() {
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
  };
  const companion: SandboxRecord = {
    ...record,
    id: 'busca-api',
    path: `${repo}/copias/busca-api`,
    context: 'busca',
  };
  records.put(record);
  records.put(companion);
  const runs = new RunsRepository();
  const docker = new RecordedDocker();
  const stop = new StopService(records, runs, new ViewService(runs), docker);
  const discard = new DiscardService(git, new FsAdapter(folder()), docker);
  const remove = new RemoveService(records, runs, discard, stop);
  const disband = new DisbandService(records, new RetireService(records, git, remove));
  return { git, records, record, companion, disband };
}

describe('DisbandService', () => {
  test('[SBDSBS-BUS-U01] the sandbox goes with the ones that follow it, these first', async () => {
    const { git, records, disband } = world();
    expect(await disband.execute('busca')).toStrictEqual({ ok: true, value: 'busca' });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(git.bases).toStrictEqual(['main', 'main']);
  });

  test('[SBDSBS-BUS-U02] a follower with work to lose stops everything there, and the sandbox stays', async () => {
    const { git, records, record, companion, disband } = world();
    git.pending.set(companion.path, { changed: 1, unpushed: 0 });
    expect(await disband.execute('busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'uncommitted-work',
        message:
          'A worktree tem 1 arquivo(s) com mudança sem commit: faça o commit ou descarte antes de apagar.',
      },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [record, companion] });
  });
});
