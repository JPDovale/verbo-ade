import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { DiscardService } from './discard.service';
import { RemoveService } from './remove.service';
import { ResetService } from './reset.service';
import { StopService } from './stop.service';
import { SweepService } from './sweep.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-sweep-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * A pasta dos sandboxes e um sandbox gravado nela: na pasta de quem chamou (com `sidecar`) ou uma
 * cópia (a pasta `<id>` dentro da dos sandboxes), com portas ou sem.
 */
function sandbox(copies: string, id: string, fields: Partial<SandboxRecord> = {}): SandboxRecord {
  mkdirSync(join(copies, id), { recursive: true });
  mkdirSync(join(copies, `${id}.docker`), { recursive: true });
  return {
    id,
    project: '/repos/loja',
    name: id,
    path: join(copies, id),
    from: 'main',
    branch: id,
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'task',
    ...fields,
  };
}

/** Os registros, os estados com o relógio dado e a limpeza montada como no servidor. */
function world() {
  const copies = folder();
  const clock = new FixedMock('2026-12-01T10:00:00.000Z');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository(clock);
  const view = new ViewService(runs);
  const docker = new RecordedMock();
  const folders = new FsAdapter(copies);
  const stop = new StopService(records, runs, view, docker);
  const discard = new DiscardService(new FixedGit([]), folders, docker);
  const sweep = new SweepService(
    records,
    runs,
    new RemoveService(records, runs, discard, stop),
    new ResetService(records, stop, docker, folders),
  );
  return { copies, clock, records, runs, docker, sweep };
}

describe('SweepService', () => {
  test('[SWEEP-BUS-U01] a sandbox in a folder of its own, unused for an hour, is removed; the folder stays', async () => {
    const { copies, clock, records, sweep } = world();
    const own = sandbox(copies, 'pasta', {
      kind: 'sandbox',
      sidecar: join(copies, 'pasta.docker'),
    });
    records.put(own);
    clock.set('2026-12-01T11:00:00.000Z');
    expect(await sweep.execute()).toStrictEqual({
      ok: true,
      value: { removed: ['pasta'], failed: [] },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect([existsSync(own.path), existsSync(join(copies, 'pasta.docker'))]).toStrictEqual([
      true,
      false,
    ]);
  });

  test('[SWEEP-BUS-U02] the copy of a task loses only its environment: the worktree and the record stay', async () => {
    const { copies, clock, records, docker, sweep } = world();
    const copy = sandbox(copies, 'tarefa');
    records.put(copy);
    clock.set('2026-12-01T12:00:00.000Z');
    expect(await sweep.execute()).toStrictEqual({
      ok: true,
      value: { removed: ['tarefa'], failed: [] },
    });
    expect(records.get('tarefa')).toStrictEqual({
      ok: true,
      value: { ...copy, ports: {}, open: null, prepared: false },
    });
    expect(docker.downed).toStrictEqual([`${copy.path}.docker`]);
    expect([existsSync(copy.path), existsSync(`${copy.path}.docker`)]).toStrictEqual([true, false]);
  });

  test('[SWEEP-BUS-U03] used less than an hour ago, a slot, a copy that never went up and one on its way stay', async () => {
    const { copies, clock, records, runs, sweep } = world();
    records.put(sandbox(copies, 'usado'));
    records.put(sandbox(copies, 'vaga', { kind: 'slot' }));
    records.put(sandbox(copies, 'nova', { ports: {}, open: null }));
    records.put(sandbox(copies, 'subindo'));
    runs.set('subindo', 'starting');
    clock.set('2026-12-01T10:40:00.000Z');
    runs.touch('usado');
    clock.set('2026-12-01T11:30:00.000Z');
    expect(await sweep.execute()).toStrictEqual({ ok: true, value: { removed: [], failed: [] } });
    const left = records.all();
    expect(left.ok && left.value.map((record) => record.id)).toStrictEqual([
      'usado',
      'vaga',
      'nova',
      'subindo',
    ]);
  });
});
