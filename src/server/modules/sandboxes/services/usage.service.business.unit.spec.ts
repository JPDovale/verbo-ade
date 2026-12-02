import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { RecordedMock } from '../../../shared/providers/docker/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedMeter } from '../../../shared/providers/meter/mocks/fixed.mock';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { UsageService } from './usage.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-usage-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um sandbox do projeto dado, na pasta `/sandboxes/<id>` (a do docker ao lado). */
function sandbox(id: string, fields: Partial<SandboxRecord> = {}): SandboxRecord {
  return {
    id,
    project: '/repos/loja',
    name: id,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: id,
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    ...fields,
  };
}

/** A aplicação de `a`, rodando no processo 1001. */
const APP: Supervised = {
  onOutput: () => null,
  stop: () => Promise.resolve(),
  exit: Promise.resolve(0),
  expired: () => false,
  pid: 1001,
};

/**
 * Quatro sandboxes (`a` no ar, com a aplicação no processo 1001; `b` parado; uma vaga de testes; um
 * de outro projeto), os containers de `a` gastando e o consumo montado como no servidor.
 */
function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put(sandbox('a'));
  records.put(sandbox('b'));
  records.put(sandbox('vaga', { kind: 'slot' }));
  records.put(sandbox('outro', { project: '/repos/blog' }));
  const clock = new FixedClock('2026-12-01T10:00:00.000Z');
  const runs = new RunsRepository(clock);
  runs.bind('a', APP);
  const docker = new RecordedMock();
  docker.spent['/sandboxes/a.docker'] = { cpu: 10, memory: 300 };
  const meter = new FixedMeter({ 1001: { cpu: 5.26, memory: 200 } });
  return { clock, runs, usage: new UsageService(records, runs, docker, meter) };
}

describe('UsageService', () => {
  test('[USAGE-BUS-U01] each sandbox of the project spends its application and its containers together; the stopped one, nothing', async () => {
    expect(await world().usage.execute('/repos/loja')).toStrictEqual({
      ok: true,
      value: [
        { id: 'a', cpu: 15.3, memory: 500 },
        { id: 'b', cpu: 0, memory: 0 },
      ],
    });
  });

  test('[USAGE-BUS-U02] reading the usage does not count as using the sandbox', async () => {
    const { clock, runs, usage } = world();
    clock.set('2026-12-01T10:20:00.000Z');
    await usage.execute('/repos/loja');
    expect(runs.idle('a')).toBe(20 * 60_000);
  });
});
