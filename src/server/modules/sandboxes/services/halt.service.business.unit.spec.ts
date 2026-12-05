import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { HaltService } from './halt.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-halt-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O sandbox `busca` (o docker dele em `busca.docker`, com os serviços dados no ar) e a parada por serviço montada como no servidor. */
function world(up: string[] = []) {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca',
    project: '/repos/loja',
    name: 'Busca',
    path: '/repos/busca',
    from: 'main',
    branch: 'busca',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar: '/sandboxes/busca.docker',
  };
  records.put(record);
  const docker = new RecordedMock();
  docker.up['/sandboxes/busca.docker'] = up;
  return { record, records, docker, halt: new HaltService(records, docker) };
}

describe('HaltService', () => {
  test('[HALT00-BUS-U01] stops only the services given, in the docker of the sandbox, and leaves the choice as it is', async () => {
    const { record, records, docker, halt } = world(['db', 'inference', 'worker']);
    expect(await halt.execute('busca', ['inference', 'kafka'])).toStrictEqual({
      ok: true,
      value: ['inference'],
    });
    expect(docker.halted).toStrictEqual([
      { folder: '/sandboxes/busca.docker', services: ['inference', 'kafka'] },
    ]);
    expect(docker.up['/sandboxes/busca.docker']).toStrictEqual(['db', 'worker']);
    expect(records.get('busca')).toStrictEqual({ ok: true, value: record });
  });

  test('[HALT00-BUS-U02] a sandbox that does not exist stops nothing', async () => {
    const { docker, halt } = world(['db']);
    const halted = await halt.execute('outro', ['db']);
    expect(halted.ok).toBe(false);
    expect(docker.halted).toStrictEqual([]);
  });
});
