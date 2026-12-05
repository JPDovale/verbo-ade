import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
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

describe('UsageHandler (contract)', () => {
  test('[USAGEH-CTR-U01] serves the usage operation of the sandboxes contract', () => {
    expect(world().contract).toBe(sandboxesContract.usage);
  });

  test('[USAGEH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(world(), { project: '/repos/loja' });
    expect(answer.ok && sandboxesContract.usage.output.safeParse(answer.value).success).toBe(true);
  });
});
