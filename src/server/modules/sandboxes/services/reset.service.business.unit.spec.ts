import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import { RunsRepository } from '../repositories/runs.repository';
import { ResetService } from './reset.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-reset-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A aplicação da cópia, rodando. */
const APP: Supervised = {
  onOutput: () => null,
  stop: () => Promise.resolve(),
  exit: Promise.resolve(0),
  expired: () => false,
  pid: 1001,
};

/** A cópia de uma tarefa no ar (com a pasta do docker ao lado) e o reset montado como no servidor. */
function world() {
  const copies = folder();
  mkdirSync(join(copies, 'tarefa'));
  mkdirSync(join(copies, 'tarefa.docker'));
  const record: SandboxRecord = {
    id: 'tarefa',
    project: '/repos/loja',
    name: 'tarefa',
    path: join(copies, 'tarefa'),
    from: 'main',
    branch: 'verbo/tarefa',
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'task',
    services: ['postgres'],
  };
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put(record);
  const runs = new RunsRepository();
  const docker = new RecordedMock();
  const stop = new StopService(records, runs, new ViewService(runs), docker);
  return {
    copies,
    record,
    records,
    runs,
    docker,
    reset: new ResetService(records, stop, docker, new FsAdapter(copies)),
  };
}

describe('ResetService', () => {
  test('[RESET-BUS-U01] stops the application, takes the containers down and gives the ports back, keeping the worktree', async () => {
    const { copies, record, records, runs, docker, reset } = world();
    runs.set('tarefa', 'running');
    runs.bind('tarefa', APP);
    const ready = { ...record, ports: {}, open: null, prepared: false };
    expect(await reset.execute('tarefa')).toStrictEqual({ ok: true, value: ready });
    expect(records.get('tarefa')).toStrictEqual({ ok: true, value: ready });
    expect(docker.downed).toStrictEqual([`${record.path}.docker`]);
    expect([existsSync(record.path), existsSync(join(copies, 'tarefa.docker'))]).toStrictEqual([
      true,
      false,
    ]);
  });

  test('[RESET-BUS-U02] a sandbox that does not exist is refused', async () => {
    expect(await world().reset.execute('outro')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox outro não existe.' },
    });
  });
});
