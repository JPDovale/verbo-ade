import { describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { RunsRepository } from '../repositories/runs.repository';
import { ViewService } from './view.service';

const RECORD: SandboxRecord = {
  id: 'loja-t1',
  project: '/repos/loja',
  name: 'Loja',
  path: '/sandboxes/loja-t1',
  from: 'main',
  branch: 'loja',
  ports: { API_PORT: 20000, WEB_PORT: 20001 },
  open: 'WEB_PORT',
  prepared: true,
  created: '2026-11-26T12:00:00.000Z',
};

describe('ViewService', () => {
  test('[VIEW-BUS-U01] a sandbox is seen with the state of now and the address of the open port', () => {
    const runs = new RunsRepository();
    runs.set('loja-t1', 'running');
    expect(new ViewService(runs).execute(RECORD)).toStrictEqual({
      id: 'loja-t1',
      kind: 'sandbox',
      project: '/repos/loja',
      name: 'Loja',
      path: '/sandboxes/loja-t1',
      from: 'main',
      branch: 'loja',
      ports: { API_PORT: 20000, WEB_PORT: 20001 },
      status: 'running',
      url: 'http://localhost:20001',
      error: null,
    });
  });

  test('[VIEW-BUS-U02] a sandbox that never went up has no address', () => {
    const view = new ViewService(new RunsRepository());
    expect(view.execute({ ...RECORD, ports: {}, open: null, branch: null })).toStrictEqual({
      id: 'loja-t1',
      kind: 'sandbox',
      project: '/repos/loja',
      name: 'Loja',
      path: '/sandboxes/loja-t1',
      from: 'main',
      branch: null,
      ports: {},
      status: 'stopped',
      url: null,
      error: null,
    });
  });

  test('[VIEW-BUS-U03] an open port without a lease has no address, and a failure shows its error', () => {
    const runs = new RunsRepository();
    runs.set('loja-t1', 'failed', 'A aplicação saiu com o código 1.');
    const seen = new ViewService(runs).execute({ ...RECORD, ports: { API_PORT: 20000 } });
    expect(seen.url).toBe(null);
    expect(seen.status).toBe('failed');
    expect(seen.error).toBe('A aplicação saiu com o código 1.');
  });
  test('[VIEW-BUS-U04] a copy with nothing started is only a worktree; started, a task sandbox; a test slot or an old record, a sandbox', () => {
    const view = new ViewService(new RunsRepository());
    expect(view.execute({ ...RECORD, kind: 'task' }).kind).toBe('task');
    expect(view.execute({ ...RECORD, kind: 'task', ports: {} }).kind).toBe('worktree');
    expect(view.execute({ ...RECORD, kind: 'slot' }).kind).toBe('sandbox');
    expect(view.execute(RECORD).kind).toBe('sandbox');
  });

  test('[VIEW-BUS-U05] going up or up, the sandbox shows whether each checked port answers', () => {
    const runs = new RunsRepository();
    const view = new ViewService(runs);
    runs.set('loja-t1', 'running');
    expect(view.execute(RECORD).health).toBe(undefined);
    runs.heal('loja-t1', 'WEB_PORT', true);
    runs.heal('loja-t1', 'API_PORT', false);
    expect(view.execute(RECORD).health).toStrictEqual({ WEB_PORT: true, API_PORT: false });
    runs.set('loja-t1', 'stopped');
    expect(view.execute(RECORD).health).toBe(undefined);
  });

  test('[VIEW-BUS-U06] in the queue, with a limit of the machine, the sandbox shows why it waits now', () => {
    const runs = new RunsRepository();
    runs.set('loja-t1', 'queued');
    runs.wait('loja-t1', 'machine');
    expect(new ViewService(runs).execute(RECORD)).toStrictEqual({
      id: 'loja-t1',
      kind: 'sandbox',
      project: '/repos/loja',
      name: 'Loja',
      path: '/sandboxes/loja-t1',
      from: 'main',
      branch: 'loja',
      ports: { API_PORT: 20000, WEB_PORT: 20001 },
      status: 'queued',
      url: 'http://localhost:20001',
      error: null,
      waitsFor: 'machine',
    });
  });
});
