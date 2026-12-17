import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { StateRepository } from '../repositories/state.repository';
import { RunsService } from './runs.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-runs-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma execução de ontem, com o chat dado. */
function run(chat: string | null) {
  return {
    scheduled: '2026-11-30T09:00:00.000Z',
    at: '2026-11-30T09:00:01.000Z',
    late: false,
    manual: false,
    chat,
  };
}

/** A pasta privada (o que não se lê nela vem em `failures`), os turnos e o service. */
function world(failures: Readonly<Record<string, AppError>> = {}) {
  const secret = new FsAdapter(folder());
  const state = new StateRepository(secret);
  const turns = new TurnsRepository();
  const runs = new RunsService(new StateRepository(new FaultyMock(secret, failures)), turns);
  return { state, turns, runs };
}

describe('RunsService', () => {
  test('[TGRUNS-BUS-U01] a trigger this machine never saw has no runs and is not running', () => {
    const w = world();
    expect(w.runs.execute('/loja', 'revisao')).toStrictEqual({
      ok: true,
      value: { running: false, runs: [], machine: false },
    });
  });

  test('[TGRUNS-BUS-U02] the trigger runs while the chat of any of its runs does (an older conversation too)', () => {
    const w = world();
    w.state.record('/loja', 'revisao', run('c1'));
    w.state.record('/loja', 'revisao', run('c2'));
    w.turns.start('c2');
    expect(w.runs.execute('/loja', 'revisao')).toStrictEqual({
      ok: true,
      value: { running: true, runs: [run('c2'), run('c1')], machine: false },
    });
    w.turns.finish('c2');
    w.turns.start('c1');
    const older = w.runs.execute('/loja', 'revisao');
    expect(older.ok && older.value.running).toBe(true);
    w.turns.finish('c1');
    const after = w.runs.execute('/loja', 'revisao');
    expect(after.ok && after.value.running).toBe(false);
  });

  test('[TGRUNS-BUS-U03] a last run that did not start (no chat) is not running', () => {
    const w = world();
    w.state.record('/loja', 'revisao', run(null));
    const read = w.runs.execute('/loja', 'revisao');
    expect(read.ok && read.value.running).toBe(false);
  });

  test('[TGRUNS-BUS-U04] a state that cannot be read comes back', () => {
    const w = world({ 'triggers.json': { code: 'io-failed', message: 'disco cheio' } });
    expect(w.runs.execute('/loja', 'revisao')).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: 'disco cheio' },
    });
  });

  test('[TGRUNS-BUS-U05] it says whether the trigger is on on this machine', () => {
    const w = world();
    w.state.arm('/loja', 'revisao', true, '2026-12-01T09:00:00.000Z');
    expect(w.runs.execute('/loja', 'revisao')).toStrictEqual({
      ok: true,
      value: { running: false, runs: [], machine: true },
    });
    w.state.arm('/loja', 'revisao', false, '2026-12-01T09:00:00.000Z');
    const off = w.runs.execute('/loja', 'revisao');
    expect(off.ok && off.value.machine).toBe(false);
  });
});
