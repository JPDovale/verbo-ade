import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { LeaseService, type Ports } from './lease.service';

import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-lease-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Toda a faixa das portas dos sandboxes. */
const RANGE = Array.from({ length: 12000 }, (_, index) => 20000 + index);

function sandbox(id: string, ports: Ports): SandboxRecord {
  return {
    id,
    project: '/repos/loja',
    name: id,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: null,
    ports,
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
}

function world(
  busy: readonly number[] = [],
  published: Readonly<Record<string, readonly number[]>> = {},
) {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const table = new TableMock(busy);
  const lease = new LeaseService(records, table, new RecordedDocker(published), new MemoryLog());
  /** Reserva as portas de um sandbox novo, gravando-as no registro dele (como o PrepareService). */
  const reserve = (id: string, names: readonly string[], kept: Ports = {}) =>
    lease.execute(id, names, kept, (ports) => records.put(sandbox(id, ports)));
  return { records, table, lease, reserve };
}

describe('LeaseService', () => {
  test('[LEASE-BUS-U01] the first free ports of the range go to the variables, in order', async () => {
    const { lease, table } = world();
    expect(
      await lease.execute('a', ['API_PORT', 'WEB_PORT'], {}, (ports) => ok(ports)),
    ).toStrictEqual({
      ok: true,
      value: { API_PORT: 20000, WEB_PORT: 20001 },
    });
    expect(table.checked).toStrictEqual([20000, 20001]);
  });

  test('[LEASE-BUS-U02] ports another program holds are skipped', async () => {
    const { reserve, table } = world([20000, 20002]);
    expect(await reserve('a', ['API_PORT', 'WEB_PORT'])).toStrictEqual({
      ok: true,
      value: sandbox('a', { API_PORT: 20001, WEB_PORT: 20003 }),
    });
    expect(table.checked).toStrictEqual([20000, 20001, 20002, 20003]);
  });

  test('[LEASE-BUS-U03] ports leased by other sandboxes are skipped, even when they are stopped', async () => {
    const { records, reserve, table } = world();
    records.put(sandbox('outro', { PORT: 20000, DB_PORT: 20001 }));
    expect(await reserve('a', ['PORT'])).toStrictEqual({
      ok: true,
      value: sandbox('a', { PORT: 20002 }),
    });
    expect(table.checked).toStrictEqual([20002]);
  });

  test('[LEASE-BUS-U04] two sandboxes asking at the same time never get the same port', async () => {
    const { records, reserve } = world();
    const first = reserve('a', ['PORT', 'DB_PORT']);
    const second = reserve('b', ['PORT']);
    expect(await Promise.all([first, second])).toStrictEqual([
      { ok: true, value: sandbox('a', { PORT: 20000, DB_PORT: 20001 }) },
      { ok: true, value: sandbox('b', { PORT: 20002 }) },
    ]);
    expect(records.all()).toStrictEqual({
      ok: true,
      value: [sandbox('a', { PORT: 20000, DB_PORT: 20001 }), sandbox('b', { PORT: 20002 })],
    });
  });

  test('[LEASE-BUS-U05] a sandbox keeps the ports it had while they are free, its own lease included', async () => {
    const { records, reserve } = world();
    records.put(sandbox('a', { PORT: 20000, API_PORT: 25000 }));
    expect(
      await reserve('a', ['PORT', 'API_PORT', 'WEB_PORT'], { PORT: 20000, API_PORT: 25000 }),
    ).toStrictEqual({
      ok: true,
      value: sandbox('a', { PORT: 20000, API_PORT: 25000, WEB_PORT: 20001 }),
    });
  });

  test('[LEASE-BUS-U06] a kept port that someone else took is traded for a free one', async () => {
    const { records, reserve } = world([25000]);
    records.put(sandbox('outro', { PORT: 20000 }));
    expect(
      await reserve('a', ['API_PORT', 'PORT'], { API_PORT: 25000, PORT: 20000 }),
    ).toStrictEqual({
      ok: true,
      value: sandbox('a', { API_PORT: 20001, PORT: 20002 }),
    });
  });

  test('[LEASE-BUS-U07] with the whole range taken there is no port to lease, and nothing is committed', async () => {
    const { records, reserve } = world(RANGE);
    expect(await reserve('a', ['PORT'])).toStrictEqual({
      ok: false,
      error: { code: 'no-free-port', message: 'Nenhuma porta livre entre 20000 e 31999.' },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[LEASE-BUS-U08] a commit that throws does not block the next lease', async () => {
    const { lease, reserve } = world();
    const broken = lease.execute('a', ['PORT'], {}, () => {
      throw new Error('o disco sumiu');
    });
    const next = reserve('b', ['PORT']);
    await expect(broken).rejects.toThrow('o disco sumiu');
    expect(await next).toStrictEqual({ ok: true, value: sandbox('b', { PORT: 20000 }) });
  });

  test('[LEASE-BUS-U09] sandboxes.yaml that cannot be read stops the lease', async () => {
    const error = { code: 'io-failed', message: 'sandboxes.yaml: sem permissão' };
    const records = new RecordsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'sandboxes.yaml': error }),
    );
    const table = new TableMock();
    const lease = new LeaseService(records, table, new RecordedDocker(), new MemoryLog());
    expect(await lease.execute('a', ['PORT'], {}, (ports) => ok(ports))).toStrictEqual({
      ok: false,
      error,
    });
    expect(table.checked).toStrictEqual([]);
  });

  test('[LEASE-BUS-U10] a port the own containers still hold stays with the sandbox; one another program took does not', async () => {
    const { records, reserve } = world([20000, 20001], { '/sandboxes/a.docker': [20000] });
    records.put(sandbox('a', { API_PORT: 20000, DB_PORT: 20001 }));
    expect(
      await reserve('a', ['API_PORT', 'DB_PORT'], { API_PORT: 20000, DB_PORT: 20001 }),
    ).toStrictEqual({
      ok: true,
      value: sandbox('a', { API_PORT: 20000, DB_PORT: 20002 }),
    });
  });
});
