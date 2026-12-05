import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RunsRepository } from '../repositories/runs.repository';
import { BeginService } from './begin.service';

const AT = '2026-11-28T00:00:00.000Z';
const [A, B] = ['a'.repeat(32), 'b'.repeat(32)] as const;
const roots: string[] = [];

function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'verbo-begin-'));
  roots.push(path);
  return path;
}

afterEach(() => roots.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

describe('BeginService', () => {
  test('[BEGIN-BUS-U01] a new execution starts a task of its own and stays pending, with no call yet', () => {
    const clock = new ScriptedMock(AT, [A]);
    const runs = new RunsRepository(new FsAdapter(folder()), new FsAdapter('/'), clock);
    const start = { project: '/loja', chat: 'filho', at: AT };
    expect(
      new BeginService(runs, clock).execute(start, { caller: 'pessoa', inherits: true }),
    ).toStrictEqual({
      project: '/loja',
      execution: {
        version: 1,
        executionId: A,
        taskId: A,
        startedAt: AT,
        finishedAt: null,
        elapsedMs: null,
        calls: [],
        pullRequests: [],
      },
      active: {},
    });
    expect(runs.pending(A)).toBe(true);
  });

  test('[BEGIN-BUS-U02] an id already pending, or a clock without ids, starts nothing', () => {
    const clock = new ScriptedMock(AT, [A, A]);
    const runs = new RunsRepository(new FsAdapter(folder()), new FsAdapter('/'), clock);
    const begin = new BeginService(runs, clock);
    const start = { project: '/loja', chat: 'filho', at: AT };
    const entry = { caller: 'pessoa', inherits: true };
    expect(begin.execute(start, entry)?.execution.executionId).toBe(A);
    expect(begin.execute(start, entry)).toBeUndefined();
    expect(begin.execute(start, entry)).toBeUndefined();
    expect([runs.pending(A), runs.pending(B)]).toStrictEqual([true, false]);
  });
});
