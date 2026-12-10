import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { type TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { QueueRepository } from '../repositories/queue.repository';

const AT = '2026-11-26T12:00:00.000Z';

const roots: string[] = [];

/** Uma pasta de configuração vazia, apagada no fim do caso. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-queue-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A fila gravando numa pasta nova (ou na dada). */
function fresh(dir = root()): QueueRepository {
  return new QueueRepository(new FsAdapter(dir));
}

/** Uma execução na fila do projeto `/loja`, com os campos dados. */
function queued(id: string, fields: Partial<TestRun> = {}): TestRun {
  return {
    id,
    project: '/loja',
    source: '/loja',
    branch: 'main',
    commit: 'foto-1',
    base: null,
    suites: ['unit'],
    requester: null,
    status: 'queued',
    slot: null,
    ahead: 0,
    created: AT,
    started: null,
    finished: null,
    results: [],
    error: null,
    ...fields,
  };
}

/** A execução como ela fica gravada: sem o `ahead`, que é da fila. */
function stored(id: string, fields: Partial<TestRun> = {}): Omit<TestRun, 'ahead'> {
  const { ahead: _ahead, ...run } = queued(id, fields);
  return run;
}

/** O `run.yaml` da execução, lido de volta do disco. */
function file(dir: string, id: string): unknown {
  return new FsAdapter(dir).readData(`tests/${id}/run.yaml`);
}

describe('QueueRepository', () => {
  test('[QUEUE-BUS-U01] each run in line knows how many of its project are ahead of it', () => {
    const queue = fresh();
    expect(queue.add(queued('t-a'))).toStrictEqual({ ok: true, value: queued('t-a') });
    queue.add(queued('t-o', { project: '/outra' }));
    expect(queue.add(queued('t-b'))).toStrictEqual({
      ok: true,
      value: queued('t-b', { ahead: 1 }),
    });
    queue.add(queued('t-c', { ahead: 7 }));
    expect(queue.get('t-c')).toStrictEqual(queued('t-c', { ahead: 2 }));
    queue.update('t-a', { status: 'running', slot: 1 });
    expect(queue.get('t-c')).toStrictEqual(queued('t-c', { ahead: 1 }));
    expect(queue.get('t-a')).toStrictEqual(queued('t-a', { status: 'running', slot: 1 }));
    expect(queue.get('t-nada')).toBe(undefined);
  });

  test('[QUEUE-BUS-U02] lists the runs of a project, or all of them, newest first', () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    queue.add(queued('t-o', { project: '/outra' }));
    queue.add(queued('t-b'));
    expect(queue.all('/loja')).toStrictEqual([queued('t-b', { ahead: 1 }), queued('t-a')]);
    expect(queue.all().map((run) => run.id)).toStrictEqual(['t-b', 't-o', 't-a']);
    expect(queue.all('/nenhum')).toStrictEqual([]);
  });

  test('[QUEUE-BUS-U03] the next is the oldest in line of the project', () => {
    const queue = fresh();
    expect(queue.next('/loja')).toBe(undefined);
    queue.add(queued('t-o', { project: '/outra' }));
    queue.add(queued('t-a', { status: 'running', slot: 1 }));
    queue.add(queued('t-b'));
    queue.add(queued('t-c'));
    expect(queue.next('/loja')).toStrictEqual(queued('t-b'));
  });

  test('[QUEUE-BUS-U04] the busy slots are the ones of the running runs of the project', () => {
    const queue = fresh();
    queue.add(queued('t-a', { status: 'running', slot: 2 }));
    queue.add(queued('t-b', { status: 'passed', slot: 1 }));
    queue.add(queued('t-c', { status: 'running', slot: null }));
    queue.add(queued('t-o', { project: '/outra', status: 'running', slot: 1 }));
    queue.add(queued('t-d', { status: 'running', slot: 3 }));
    expect(queue.busy('/loja')).toStrictEqual([2, 3]);
  });

  test('[QUEUE-BUS-U05] a run that ends wakes who waits for it, and waiting for one that is over answers at once', async () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    const first = queue.wait('t-a');
    const second = queue.wait('t-a');
    expect(queue.update('t-a', { status: 'running', slot: 1 })).toStrictEqual(
      queued('t-a', { status: 'running', slot: 1 }),
    );
    const done = queued('t-a', { status: 'passed', slot: 1, finished: AT });
    expect(queue.update('t-a', { status: 'passed', finished: AT })).toStrictEqual(done);
    expect(await first).toStrictEqual(done);
    expect(await second).toStrictEqual(done);
    expect(await queue.wait('t-a')).toStrictEqual(done);
    expect(await queue.wait('t-nada')).toBe(undefined);
    expect(queue.update('t-nada', { status: 'passed' })).toBe(undefined);
  });

  test('[QUEUE-BUS-U06] results are added in order, and the cancel request is remembered', () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    const unit = { suite: 'unit', status: 'passed', code: 0, seconds: 1.5, tail: 'ok' } as const;
    const e2e = { suite: 'e2e', status: 'skipped', code: null, seconds: 0, tail: '' } as const;
    queue.record('t-a', unit);
    queue.record('t-a', e2e);
    queue.record('t-nada', unit);
    expect(queue.get('t-a')?.results).toStrictEqual([unit, e2e]);
    expect(queue.cancelled('t-a')).toBe(false);
    queue.cancel('t-a');
    queue.cancel('t-nada');
    expect(queue.cancelled('t-a')).toBe(true);
    expect(queue.cancelled('t-nada')).toBe(false);
  });

  test('[QUEUE-BUS-U07] keeps the output of a run, only the end of it when it is too long', () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    queue.add(queued('t-b'));
    expect(queue.log('t-a')).toBe('');
    queue.keep('t-a', 'tudo certo\n');
    queue.keep('t-b', `${'a'.repeat(10)}${'b'.repeat(2 * 1024 * 1024)}`);
    queue.keep('t-nada', 'nada');
    expect(queue.log('t-a')).toBe('tudo certo\n');
    expect(queue.log('t-b')).toBe('b'.repeat(2 * 1024 * 1024));
    expect(queue.log('t-nada')).toBe('nada');
  });

  test('[QUEUE-BUS-U08] only the newest finished runs stay (the older ones leave the disk), and the ones in line or running keep their place', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.add(queued('t-fila'));
    queue.add(queued('t-roda', { status: 'running', slot: 1 }));
    Array.from({ length: 201 }, (_, at) => `t-${String(at)}`).forEach((id) =>
      queue.add(queued(id, { status: 'passed' })),
    );
    expect(queue.all().length).toBe(202);
    expect(
      queue
        .all()
        .map((run) => run.id)
        .slice(-3),
    ).toStrictEqual(['t-1', 't-roda', 't-fila']);
    expect(readdirSync(join(dir, 'tests')).includes('t-0')).toBe(false);
    queue.add(queued('t-201', { status: 'failed' }));
    const ids = queue.all().map((run) => run.id);
    expect(ids.length).toBe(202);
    expect(ids.slice(0, 2)).toStrictEqual(['t-201', 't-200']);
    expect(ids.slice(-3)).toStrictEqual(['t-2', 't-roda', 't-fila']);
    expect(fresh(dir).all().length).toBe(202);
  });

  test('[QUEUE-BUS-U09] each run is written to tests/<id>/run.yaml, with the cancel request, and its output next to it', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.add(queued('t-a', { ahead: 3 }));
    expect(file(dir, 't-a')).toStrictEqual({
      ok: true,
      value: { version: 1, run: stored('t-a'), cancelled: false },
    });
    queue.update('t-a', { status: 'running', slot: 2, started: AT });
    const unit = { suite: 'unit', status: 'passed', code: 0, seconds: 1.5, tail: 'ok' } as const;
    queue.record('t-a', unit);
    queue.cancel('t-a');
    expect(file(dir, 't-a')).toStrictEqual({
      ok: true,
      value: {
        version: 1,
        run: stored('t-a', { status: 'running', slot: 2, started: AT, results: [unit] }),
        cancelled: true,
      },
    });
    queue.keep('t-a', 'tudo certo\n');
    expect(readdirSync(join(dir, 'tests'))).toStrictEqual(['t-a']);
    expect(readdirSync(join(dir, 'tests/t-a')).toSorted()).toStrictEqual([
      'output.log',
      'run.yaml',
    ]);
    expect(readFileSync(join(dir, 'tests/t-a/output.log'), 'utf8')).toBe('tudo certo\n');
  });

  test('[QUEUE-BUS-U10] a new queue on the same folder reads the runs back in the order they were created', () => {
    const dir = root();
    const before = fresh(dir);
    before.add(queued('t-late', { created: '2026-11-26T12:00:03.000Z' }));
    before.add(queued('t-early', { created: '2026-11-26T12:00:01.000Z' }));
    before.add(queued('t-mid', { created: '2026-11-26T12:00:02.000Z' }));
    before.add(queued('t-o', { project: '/outra', created: '2026-11-26T12:00:04.000Z' }));
    before.update('t-mid', { status: 'running', slot: 1, started: AT });
    before.cancel('t-late');
    const after = fresh(dir);
    expect(after.all().map((run) => run.id)).toStrictEqual(['t-o', 't-late', 't-mid', 't-early']);
    expect(after.next('/loja')).toStrictEqual(
      queued('t-early', { created: '2026-11-26T12:00:01.000Z' }),
    );
    expect(after.get('t-late')).toStrictEqual(
      queued('t-late', { created: '2026-11-26T12:00:03.000Z', ahead: 1 }),
    );
    expect(after.get('t-mid')).toStrictEqual(
      queued('t-mid', {
        created: '2026-11-26T12:00:02.000Z',
        status: 'running',
        slot: 1,
        started: AT,
      }),
    );
    expect(after.cancelled('t-late')).toBe(true);
    expect(after.cancelled('t-early')).toBe(false);
    expect(after.busy('/loja')).toStrictEqual([1]);
    expect(after.waiting()).toStrictEqual(['/loja', '/outra']);
  });

  test('[QUEUE-BUS-U11] a broken run.yaml or a loose file in tests/ is left out of the queue', () => {
    const dir = root();
    fresh(dir).add(queued('t-a'));
    mkdirSync(join(dir, 'tests/t-ruim'), { recursive: true });
    writeFileSync(join(dir, 'tests/t-ruim/run.yaml'), 'version: 0\n');
    mkdirSync(join(dir, 'tests/t-vazia'), { recursive: true });
    writeFileSync(join(dir, 'tests/solto.yaml'), 'version: 1\n');
    expect(fresh(dir).all()).toStrictEqual([queued('t-a')]);
    expect(fresh().all()).toStrictEqual([]);
  });

  test('[QUEUE-BUS-U93] a run that does not read is moved to the quarantine, not dropped in silence', () => {
    const dir = root();
    mkdirSync(join(dir, 'tests/t-ruim'), { recursive: true });
    writeFileSync(join(dir, 'tests/t-ruim/run.yaml'), 'version: 1\nrun: nada\n');
    expect(fresh(dir).all()).toStrictEqual([]);
    expect(readdirSync(join(dir, 'tests'))).toStrictEqual([]);
    const [moved = ''] = readdirSync(join(dir, 'quarantine/tests'));
    expect(moved.startsWith('t-ruim.')).toBe(true);
    expect(readFileSync(join(dir, 'quarantine/tests', moved, 'run.yaml'), 'utf8')).toBe(
      'version: 1\nrun: nada\n',
    );
  });

  test('[QUEUE-BUS-U94] a broken cache file is moved to the quarantine, and a missing one is not', () => {
    const dir = root();
    fresh(dir).add(queued('t-1'));
    writeFileSync(join(dir, 'tests', 'cache.yaml'), 'entries: nada\n');
    expect(fresh(dir).cache()).toStrictEqual([]);
    const [moved = ''] = readdirSync(join(dir, 'quarantine/tests'));
    expect(moved.startsWith('cache.yaml.')).toBe(true);
    const clean = root();
    expect(fresh(clean).cache()).toStrictEqual([]);
    expect(readdirSync(clean)).toStrictEqual([]);
  });

  test('[QUEUE-BUS-U12] the first add on a folder that already has runs does not enter twice', () => {
    const dir = root();
    fresh(dir).add(queued('t-a'));
    const queue = fresh(dir);
    expect(queue.add(queued('t-b'))).toStrictEqual({
      ok: true,
      value: queued('t-b', { ahead: 1 }),
    });
    expect(queue.all()).toStrictEqual([queued('t-b', { ahead: 1 }), queued('t-a')]);
    expect(queue.waiting()).toStrictEqual(['/loja']);
    expect(fresh(dir).all()).toStrictEqual([queued('t-b', { ahead: 1 }), queued('t-a')]);
  });

  test('[QUEUE-BUS-U13] a run that cannot be written is the error, and it does not enter the queue', () => {
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const queue = new QueueRepository(
      new FaultyMock(new FsAdapter(root()), { 'tests/t-a/run.yaml': broken }),
    );
    expect(queue.add(queued('t-a'))).toStrictEqual({ ok: false, error: broken });
    expect(queue.all()).toStrictEqual([]);
    expect(queue.get('t-a')).toBe(undefined);
  });

  test('[QUEUE-BUS-U14] the projects waiting are the ones with some run in line, each once', () => {
    const queue = fresh();
    expect(queue.waiting()).toStrictEqual([]);
    queue.add(queued('t-a'));
    queue.add(queued('t-o', { project: '/outra', status: 'running', slot: 1 }));
    queue.add(queued('t-b'));
    queue.add(queued('t-p', { project: '/pronta', status: 'passed' }));
    queue.add(queued('t-n', { project: '/nova' }));
    expect(queue.waiting()).toStrictEqual(['/loja', '/nova']);
    queue.update('t-a', { status: 'running', slot: 1 });
    queue.update('t-b', { status: 'cancelled' });
    expect(queue.waiting()).toStrictEqual(['/nova']);
  });

  test('[QUEUE-BUS-U15] a frozen queue keeps changing in memory but writes nothing more', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.add(queued('t-a'));
    queue.add(queued('t-b', { status: 'running', slot: 1, started: AT }));
    queue.keep('t-b', 'antes\n');
    queue.freeze();
    expect(queue.add(queued('t-c'))).toStrictEqual({
      ok: true,
      value: queued('t-c', { ahead: 1 }),
    });
    queue.update('t-a', { status: 'cancelled' });
    queue.record('t-b', { suite: 'unit', status: 'passed', code: 0, seconds: 1, tail: '' });
    queue.cancel('t-b');
    queue.keep('t-b', 'depois\n');
    expect(queue.get('t-a')).toStrictEqual(queued('t-a', { status: 'cancelled' }));
    expect(queue.cancelled('t-b')).toBe(true);
    expect(readdirSync(join(dir, 'tests')).toSorted()).toStrictEqual(['t-a', 't-b']);
    expect(file(dir, 't-a')).toStrictEqual({
      ok: true,
      value: { version: 1, run: stored('t-a'), cancelled: false },
    });
    expect(file(dir, 't-b')).toStrictEqual({
      ok: true,
      value: {
        version: 1,
        run: stored('t-b', { status: 'running', slot: 1, started: AT }),
        cancelled: false,
      },
    });
    expect(queue.log('t-b')).toBe('antes\n');
    expect(
      fresh(dir)
        .all()
        .map((run) => run.id),
    ).toStrictEqual(['t-b', 't-a']);
  });

  test('[QUEUE-BUS-U16] the output of a run survives a new queue on the same folder', () => {
    const dir = root();
    const before = fresh(dir);
    before.add(queued('t-a', { status: 'passed', finished: AT }));
    before.keep('t-a', 'unit: ok\ne2e: ok\n');
    const after = fresh(dir);
    expect(after.log('t-a')).toBe('unit: ok\ne2e: ok\n');
    expect(after.log('t-nada')).toBe('');
    expect(after.get('t-a')).toStrictEqual(queued('t-a', { status: 'passed', finished: AT }));
  });

  test('[QUEUE-BUS-U17] the path of the log is there once it was kept', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.add(queued('t-1'));
    expect(queue.logPath('t-1')).toBe(null);
    queue.keep('t-1', 'saída');
    expect(queue.logPath('t-1')).toBe(`${dir}/tests/t-1/output.log`);
  });

  test('[QUEUE-BUS-U92] keeps the output also as a terminal shows it; old runs give the clean one', () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    queue.add(queued('t-b'));
    const green = `${String.fromCharCode(27)}[32mok${String.fromCharCode(27)}[0m\n`;
    queue.keep('t-a', 'ok\n', green);
    queue.keep('t-b', 'antiga\n');
    expect([queue.log('t-a'), queue.log('t-a', true), queue.log('t-b', true)]).toStrictEqual([
      'ok\n',
      green,
      'antiga\n',
    ]);
  });
});

/** Uma bateria guardada no cache. */
const ENTRY = { key: 'k1', run: 't-1', suite: 'unit', code: 0, seconds: 42, tail: 'tudo certo' };

describe('QueueRepository cache', () => {
  test('[QUEUE-BUS-U27] the cache written is read back as it was; a frozen queue keeps it only in memory', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.store([ENTRY]);
    expect([queue.cache(), fresh(dir).cache()]).toStrictEqual([[ENTRY], [ENTRY]]);
    const other = root();
    const frozen = fresh(other);
    frozen.freeze();
    frozen.store([ENTRY]);
    expect([frozen.cache(), fresh(other).cache()]).toStrictEqual([[ENTRY], []]);
  });

  test('[QUEUE-BUS-U25] a broken cache file counts as an empty cache, and the runs beside it still load', () => {
    const dir = root();
    fresh(dir).add(queued('t-1'));
    writeFileSync(join(dir, 'tests', 'cache.yaml'), 'version: 0\nentries: nada\n');
    const queue = fresh(dir);
    expect(queue.cache()).toStrictEqual([]);
    expect(queue.all().map((run) => run.id)).toStrictEqual(['t-1']);
    queue.store([ENTRY]);
    expect(fresh(dir).cache()).toStrictEqual([ENTRY]);
  });

  test('[QUEUE-BUS-U95] counts the runs in a slot in every project, and lists the ones in line of every project in the order they came', () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    queue.add(queued('t-o', { project: '/outra' }));
    queue.add(queued('t-b'));
    queue.add(queued('t-p', { project: '/outra' }));
    queue.update('t-a', { status: 'running', slot: 1 });
    queue.update('t-o', { status: 'running', slot: 1 });
    queue.update('t-p', { status: 'running', slot: null });
    expect(queue.running()).toBe(2);
    expect(queue.queued()).toStrictEqual([queued('t-b')]);
  });

  test('[QUEUE-BUS-U96] with a limit of the machine, a run in line says why it waits: its project full, or only the machine', () => {
    const queue = fresh();
    queue.add(queued('t-a'));
    queue.add(queued('t-o', { project: '/outra' }));
    queue.add(queued('t-b'));
    queue.update('t-a', { status: 'running', slot: 1 });
    queue.readMachine(() => 1);
    queue.moved(
      new Map([
        ['/loja', 1],
        ['/outra', 2],
      ]),
    );
    expect([queue.get('t-o'), queue.get('t-b')]).toStrictEqual([
      queued('t-o', { project: '/outra', waitsFor: 'machine' }),
      queued('t-b', { waitsFor: 'project' }),
    ]);
    queue.readMachine(() => null);
    queue.moved(new Map());
    expect([queue.get('t-o'), queue.get('t-b')]).toStrictEqual([
      queued('t-o', { project: '/outra' }),
      queued('t-b'),
    ]);
  });

  test('[QUEUE-BUS-U97] each change of the reason is told to the clients without writing the run, and the same reason is not told again', () => {
    const dir = root();
    const transport = new RecordedMock();
    const queue = new QueueRepository(new FsAdapter(dir), transport);
    queue.add(queued('t-a'));
    queue.add(queued('t-b'));
    queue.update('t-a', { status: 'running', slot: 1 });
    const written = readFileSync(join(dir, 'tests/t-b/run.yaml'), 'utf8');
    transport.calls.splice(0);
    queue.readMachine(() => 1);
    queue.moved(new Map([['/loja', 1]]));
    queue.moved(new Map([['/loja', 1]]));
    queue.moved(new Map([['/loja', 2]]));
    queue.readMachine(() => 3);
    queue.moved(new Map());
    expect(transport.published).toStrictEqual([
      { name: 'tests:changed', data: { project: '/loja', id: 't-b' } },
      { name: 'tests:changed', data: { project: '/loja', id: 't-b' } },
    ]);
    expect(queue.get('t-b')).toStrictEqual(queued('t-b', { waitsFor: 'machine' }));
    expect(readFileSync(join(dir, 'tests/t-b/run.yaml'), 'utf8')).toBe(written);
  });

  test('[QUEUE-BUS-U98] the reason is never written: a run added with one is stored without it', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.add(queued('t-a', { waitsFor: 'machine' }));
    expect(file(dir, 't-a')).toStrictEqual({
      ok: true,
      value: { version: 1, run: stored('t-a'), cancelled: false },
    });
  });

  test('[QUEUE-BUS-U99] the limit of the machine is read again when the queue decides: a new number, or none, says it changed, and the same one does not', () => {
    const queue = fresh();
    const machineYaml: { limit: number | null } = { limit: 2 };
    expect([queue.machine(), queue.reread()]).toStrictEqual([null, false]);
    queue.readMachine(() => machineYaml.limit);
    expect([queue.machine(), queue.reread()]).toStrictEqual([2, false]);
    machineYaml.limit = 5;
    expect([queue.reread(), queue.machine()]).toStrictEqual([true, 5]);
    machineYaml.limit = null;
    expect([queue.reread(), queue.machine(), queue.reread()]).toStrictEqual([true, null, false]);
  });
});
