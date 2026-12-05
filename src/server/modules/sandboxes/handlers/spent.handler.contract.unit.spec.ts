import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedMeter } from '../../../shared/providers/meter/mocks/fixed.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ListService } from '../services/list.service';
import { UsageService } from '../services/usage.service';
import { ViewService } from '../services/view.service';
import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import { SpentService } from '../services/spent.service';
import { SpentHandler } from './spent.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-spent-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sandbox(id: string, project: string, kind: SandboxRecord['kind']): SandboxRecord {
  return {
    id,
    project,
    kind,
    name: id,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: null,
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
  };
}

/**
 * Na loja: `a` rodando, `b` na fila, `c` parado e `t` (de uma tarefa) rodando, cada um gastando; no
 * blog, `d` rodando.
 */
function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  records.put(sandbox('a', '/repos/loja', 'sandbox'));
  records.put(sandbox('b', '/repos/loja', 'sandbox'));
  records.put(sandbox('c', '/repos/loja', 'sandbox'));
  records.put(sandbox('t', '/repos/loja', 'task'));
  records.put(sandbox('d', '/repos/blog', 'sandbox'));
  runs.set('a', 'running');
  runs.set('b', 'queued');
  runs.set('t', 'running');
  runs.set('d', 'running');
  const docker = new RecordedMock();
  docker.spent['/sandboxes/a.docker'] = { cpu: 2.5, memory: 1024 };
  docker.spent['/sandboxes/c.docker'] = { cpu: 9, memory: 4096 };
  docker.spent['/sandboxes/t.docker'] = { cpu: 1.5, memory: 512 };
  const list = new ListService(records, new ViewService(runs));
  return { list, usage: new UsageService(records, runs, docker, new FixedMeter()) };
}

function handler(): SpentHandler {
  const { list, usage } = world();
  return new SpentHandler(new SpentService(list, usage));
}

describe('SpentHandler (contract)', () => {
  test('[SPENT-CTR-U01] serves the spent operation of the sandboxes contract', () => {
    expect(handler().contract).toBe(sandboxesContract.spent);
  });

  test('[SPENT-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(handler(), { project: '/repos/loja' });
    expect(answer.ok && sandboxesContract.spent.output.safeParse(answer.value).success).toBe(true);
  });
});
