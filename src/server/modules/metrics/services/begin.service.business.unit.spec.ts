import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { executionStored } from '../../../../shared/schemas/metrics.schema';
import { SystemAdapter } from '../../../shared/providers/clock/adapters/system.adapter';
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
      new BeginService(runs).execute(start, { caller: 'pessoa', inherits: true }),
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
    const begin = new BeginService(runs);
    const start = { project: '/loja', chat: 'filho', at: AT };
    const entry = { caller: 'pessoa', inherits: true };
    expect(begin.execute(start, entry)?.execution.executionId).toBe(A);
    expect(begin.execute(start, entry)).toBeUndefined();
    expect(begin.execute(start, entry)).toBeUndefined();
    expect([runs.pending(A), runs.pending(B)]).toStrictEqual([true, false]);
  });

  test('[BEGIN-BUS-U03] the execution id comes from the clock of the metrics, so the record it becomes is valid', () => {
    // Regressão: a execução nascia com o id do relógio do servidor (8 caracteres), e todo registro
    // gravado no projeto era recusado ao ler. O id agora vem do registro, com o relógio das métricas.
    const runs = new RunsRepository(
      new FsAdapter(folder()),
      new FsAdapter('/'),
      new SystemAdapter(16),
    );
    const start = { project: '/loja', chat: 'filho', at: AT };
    const begun = new BeginService(runs).execute(start, { caller: 'pessoa', inherits: true });
    expect(begun?.execution.executionId).toMatch(/^[a-f0-9]{32}$/);
    const call = {
      id: 1,
      parentId: null,
      agent: 'regulus',
      provider: 'claude-code',
      model: null,
      effort: null,
      startedAt: AT,
      finishedAt: AT,
      durationMs: 0,
      status: 'succeeded',
      turns: 1,
      measuredTurns: 1,
      tokens: null,
      evals: [],
    };
    const record = { ...begun?.execution, finishedAt: AT, elapsedMs: 0, calls: [call] };
    expect(executionStored.safeParse(record).success).toBe(true);
  });
});
