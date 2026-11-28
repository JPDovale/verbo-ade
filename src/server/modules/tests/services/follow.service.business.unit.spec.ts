import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as ClockMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { QueueRepository } from '../repositories/queue.repository';
import { CancelService } from './cancel.service';
import { FinishService } from './finish.service';
import { FollowService } from './follow.service';
import { LocateService } from './locate.service';
import { WaitService } from './wait.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-follow-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RUN: TestRun = {
  id: 't-1',
  project: '/repos/loja',
  source: '/repos/loja',
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit'],
  requester: 'meu-chat',
  status: 'queued',
  slot: null,
  ahead: 0,
  created: '2026-11-28T12:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};

function world() {
  const shelf = root();
  const queue = new QueueRepository(new FsAdapter(shelf));
  const runs = new RunsRepository();
  const records = new RecordsRepository(new FsAdapter(root()));
  const finish = new FinishService(queue, new GitMock(['/repos/loja']), new ClockMock(), runs);
  const cancel = new CancelService(queue, runs, new LocateService(records), finish);
  queue.add(RUN);
  return { shelf, queue, follow: new FollowService(new WaitService(queue), cancel, queue) };
}

describe('FollowService', () => {
  test('[TSFOLL-BUS-U01] looking at a run gives it, with the log only once one was kept', async () => {
    const w = world();
    expect(await w.follow.execute('t-1', { wait: false })).toStrictEqual({
      ok: true,
      value: { run: RUN, log: null },
    });
    w.queue.keep('t-1', 'saída');
    expect(await w.follow.execute('t-1', { wait: false })).toStrictEqual({
      ok: true,
      value: { run: RUN, log: `${w.shelf}/tests/t-1/output.log` },
    });
  });

  test('[TSFOLL-BUS-U02] only who asked for a run cancels it', async () => {
    const w = world();
    expect(await w.follow.execute('t-1', { cancelBy: 'outro-chat' })).toStrictEqual({
      ok: false,
      error: {
        code: 'not-yours',
        message: 'A execução t-1 não foi pedida por esta conversa: só quem pediu pode cancelar.',
      },
    });
    expect(w.queue.get('t-1')?.status).toBe('queued');
    const cancelled = await w.follow.execute('t-1', { cancelBy: 'meu-chat' });
    expect(cancelled.ok && cancelled.value.run.status).toBe('cancelled');
  });

  test('[TSFOLL-BUS-U03] a run that does not exist is an error, to look at or to cancel', async () => {
    const w = world();
    const missing = {
      ok: false,
      error: { code: 'not-found', message: 'A execução t-nada não existe.' },
    };
    expect(await w.follow.execute('t-nada', { wait: true })).toStrictEqual(missing);
    expect(await w.follow.execute('t-nada', { cancelBy: 'meu-chat' })).toStrictEqual(missing);
  });
});
