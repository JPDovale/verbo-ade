import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedMeter } from '../../../shared/providers/meter/mocks/fixed.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { UsageService } from '../services/usage.service';
import { UsageHandler } from './usage.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-usage-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um sandbox parado do projeto `/repos/loja`, com os containers dele gastando, e o handler ligado. */
function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put({
    id: 'loja-t1',
    project: '/repos/loja',
    name: 'Loja',
    path: '/sandboxes/loja-t1',
    from: 'main',
    branch: 'main',
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
  });
  const docker = new RecordedMock();
  docker.spent['/sandboxes/loja-t1.docker'] = { cpu: 2.5, memory: 1024 };
  return new UsageHandler(
    new UsageService(records, new RunsRepository(), docker, new FixedMeter()),
  );
}

describe('UsageHandler', () => {
  test('[USAGEH-BUS-U01] gives what each sandbox of the project spends now', async () => {
    expect(await dispatch(world(), { project: '/repos/loja' })).toStrictEqual({
      ok: true,
      value: { usage: [{ id: 'loja-t1', cpu: 2.5, memory: 1024, total: 1024 ** 3 }] },
    });
  });

  test('[USAGEH-BUS-U02] a project without sandboxes spends nothing', async () => {
    expect(await dispatch(world(), { project: '/repos/blog' })).toStrictEqual({
      ok: true,
      value: { usage: [] },
    });
  });
});
