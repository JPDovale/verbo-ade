import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TriggerRun } from '../../../../shared/schemas/trigger.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { StateRepository } from './state.repository';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-state-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';

/** Uma execução do horário dado, no chat dado. */
function runOf(scheduled: string, chat: string | null): TriggerRun {
  return { scheduled, at: scheduled, late: false, manual: false, chat };
}

describe('StateRepository', () => {
  test('[TGSTAR-BUS-U01] a trigger never seen on this machine has no state, and nothing is written', () => {
    const dir = folder();
    expect(new StateRepository(new FsAdapter(dir)).read(LOJA, 'revisao')).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(existsSync(join(dir, 'triggers.json'))).toBe(false);
  });

  test('[TGSTAR-BUS-U02] handling a slot keeps it with no runs, and it is read back', () => {
    const dir = folder();
    const state = new StateRepository(new FsAdapter(dir));
    expect(state.handle(LOJA, 'revisao', '2026-12-01T09:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T09:00:00.000Z', runs: [] },
    });
    expect(state.read(LOJA, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T09:00:00.000Z', runs: [] },
    });
    expect(JSON.parse(readFileSync(join(dir, 'triggers.json'), 'utf8'))).toStrictEqual({
      version: 2,
      triggers: {
        'revisao@/projetos/loja': { armed: false, handled: '2026-12-01T09:00:00.000Z', runs: [] },
      },
    });
  });

  test('[TGSTAR-BUS-U03] the first run also marks its slot as handled, the newest run comes first', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const first = runOf('2026-12-01T09:00:00.000Z', 'c1');
    const second = runOf('2026-12-02T09:00:00.000Z', 'c2');
    expect(state.record(LOJA, 'revisao', first)).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T09:00:00.000Z', runs: [first] },
    });
    expect(state.record(LOJA, 'revisao', second)).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T09:00:00.000Z', runs: [second, first] },
    });
  });

  test('[TGSTAR-BUS-U04] handling a new slot keeps the runs', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const run = runOf('2026-12-01T09:00:00.000Z', 'c1');
    state.record(LOJA, 'revisao', run);
    expect(state.handle(LOJA, 'revisao', '2026-12-02T09:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-02T09:00:00.000Z', runs: [run] },
    });
  });

  test('[TGSTAR-BUS-U05] only the last 20 runs are kept', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const runs = Array.from({ length: 21 }, (_, index) =>
      runOf(`2026-12-01T09:${String(index).padStart(2, '0')}:00.000Z`, `c${String(index)}`),
    );
    runs.forEach((run) => state.record(LOJA, 'revisao', run));
    expect(state.read(LOJA, 'revisao')).toStrictEqual({
      ok: true,
      value: {
        armed: false,
        handled: '2026-12-01T09:00:00.000Z',
        runs: runs.toReversed().slice(0, 20),
      },
    });
  });

  test('[TGSTAR-BUS-U06] a fault is written on the run of the chat only', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const first = runOf('2026-12-01T09:00:00.000Z', 'c1');
    const second = runOf('2026-12-02T09:00:00.000Z', 'c2');
    state.record(LOJA, 'revisao', first);
    state.record(LOJA, 'revisao', second);
    expect(state.fault(LOJA, 'revisao', 'c1', 'A conta caiu.')).toStrictEqual({
      ok: true,
      value: {
        armed: false,
        handled: '2026-12-01T09:00:00.000Z',
        runs: [second, { ...first, error: 'A conta caiu.' }],
      },
    });
  });

  test('[TGSTAR-BUS-U09] a fault on a trigger already forgotten writes nothing', () => {
    const dir = folder();
    expect(
      new StateRepository(new FsAdapter(dir)).fault(LOJA, 'revisao', 'c1', 'A conta caiu.'),
    ).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(existsSync(join(dir, 'triggers.json'))).toBe(false);
  });

  test('[TGSTAR-BUS-U07] each trigger is kept by project and slug, and forgetting one keeps the others', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    state.handle(LOJA, 'revisao', '2026-12-01T09:00:00.000Z');
    state.handle('/projetos/blog', 'revisao', '2026-12-01T10:00:00.000Z');
    expect(state.forget(LOJA, 'revisao')).toStrictEqual({ ok: true, value: 1 });
    expect(state.read(LOJA, 'revisao')).toStrictEqual({ ok: true, value: null });
    expect(state.read('/projetos/blog', 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T10:00:00.000Z', runs: [] },
    });
  });

  test('[TGSTAR-BUS-U08] a file out of the format is an error that names it', () => {
    const dir = folder();
    writeFileSync(join(dir, 'triggers.json'), '{"version":0,"triggers":{}}');
    expect(new StateRepository(new FsAdapter(dir)).read(LOJA, 'revisao')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-trigger-state',
        message: 'triggers.json: version: Invalid input: expected 2',
      },
    });
  });

  test('[TGSTAR-BUS-U10] a file of version 1 migrates with this machine on in every entry it had, and is written back as version 2', () => {
    const dir = folder();
    const run = runOf('2026-11-30T09:00:00.000Z', 'c1');
    writeFileSync(
      join(dir, 'triggers.json'),
      JSON.stringify({
        version: 1,
        triggers: {
          'revisao@/projetos/loja': { handled: '2026-12-01T09:00:00.000Z', runs: [run] },
          'varredura@/projetos/blog': { handled: '2026-12-01T10:00:00.000Z', runs: [] },
        },
      }),
    );
    const state = new StateRepository(new FsAdapter(dir));
    expect(state.read(LOJA, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: '2026-12-01T09:00:00.000Z', runs: [run] },
    });
    expect(state.read(LOJA, 'nunca')).toStrictEqual({ ok: true, value: null });
    state.handle(LOJA, 'revisao', '2026-12-02T09:00:00.000Z');
    expect(JSON.parse(readFileSync(join(dir, 'triggers.json'), 'utf8'))).toStrictEqual({
      version: 2,
      triggers: {
        'revisao@/projetos/loja': {
          armed: true,
          handled: '2026-12-02T09:00:00.000Z',
          runs: [run],
        },
        'varredura@/projetos/blog': {
          armed: true,
          handled: '2026-12-01T10:00:00.000Z',
          runs: [],
        },
      },
    });
  });

  test('[TGSTAR-BUS-U11] a run by hand on a trigger this machine never armed is recorded with the machine still off', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const run = { ...runOf('2026-12-01T09:00:00.000Z', 'c1'), manual: true };
    expect(state.record(LOJA, 'revisao', run)).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T09:00:00.000Z', runs: [run] },
    });
  });

  test('[TGSTAR-BUS-U12] handling a slot, recording a run and writing a fault keep the flag of the machine', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const run = runOf('2026-12-02T09:00:00.000Z', 'c1');
    state.arm(LOJA, 'revisao', true, '2026-12-01T08:00:00.000Z');
    expect(state.handle(LOJA, 'revisao', '2026-12-01T09:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: '2026-12-01T09:00:00.000Z', runs: [] },
    });
    expect(state.record(LOJA, 'revisao', run)).toStrictEqual({
      ok: true,
      value: { armed: true, handled: '2026-12-01T09:00:00.000Z', runs: [run] },
    });
    expect(state.fault(LOJA, 'revisao', 'c1', 'A conta caiu.')).toStrictEqual({
      ok: true,
      value: {
        armed: true,
        handled: '2026-12-01T09:00:00.000Z',
        runs: [{ ...run, error: 'A conta caiu.' }],
      },
    });
  });

  test('[TGSTAR-BUS-U13] arming creates the missing entry from the time given; arming again or off keeps the count and the runs', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    expect(state.arm(LOJA, 'revisao', true, '2026-12-01T08:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: '2026-12-01T08:00:00.000Z', runs: [] },
    });
    const run = runOf('2026-12-01T09:00:00.000Z', 'c1');
    state.record(LOJA, 'revisao', run);
    expect(state.arm(LOJA, 'revisao', false, '2026-12-02T08:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-12-01T08:00:00.000Z', runs: [run] },
    });
    expect(state.arm(LOJA, 'revisao', true, '2026-12-03T08:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: '2026-12-01T08:00:00.000Z', runs: [run] },
    });
  });

  test('[TGSTAR-BUS-U14] forgetting a folder takes only the triggers whose folder is exactly it', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    state.arm(LOJA, 'revisao', true, '2026-12-01T08:00:00.000Z');
    state.arm(LOJA, 'varredura', false, '2026-12-01T08:00:00.000Z');
    state.arm('/projetos/loja-2', 'revisao', true, '2026-12-01T08:00:00.000Z');
    state.arm('/outro/projetos/loja', 'revisao', true, '2026-12-01T08:00:00.000Z');
    state.arm('/projetos/blog', 'revisao', true, '2026-12-01T08:00:00.000Z');
    expect(state.forget(LOJA)).toStrictEqual({ ok: true, value: 2 });
    expect(state.read(LOJA, 'revisao')).toStrictEqual({ ok: true, value: null });
    expect(state.read(LOJA, 'varredura')).toStrictEqual({ ok: true, value: null });
    const kept = {
      ok: true,
      value: { armed: true, handled: '2026-12-01T08:00:00.000Z', runs: [] },
    };
    expect(state.read('/projetos/loja-2', 'revisao')).toStrictEqual(kept);
    expect(state.read('/outro/projetos/loja', 'revisao')).toStrictEqual(kept);
    expect(state.read('/projetos/blog', 'revisao')).toStrictEqual(kept);
  });

  test('[TGSTAR-BUS-U15] forgetting a folder with nothing of it forgets none and writes nothing', () => {
    const dir = folder();
    expect(new StateRepository(new FsAdapter(dir)).forget(LOJA)).toStrictEqual({
      ok: true,
      value: 0,
    });
    expect(existsSync(join(dir, 'triggers.json'))).toBe(false);
  });

  test('[TGSTAR-BUS-U16] an entry without the flag of the machine in a file of version 2 is an error that names it', () => {
    const dir = folder();
    writeFileSync(
      join(dir, 'triggers.json'),
      '{"version":2,"triggers":{"revisao@/projetos/loja":{"handled":"x","runs":[]}}}',
    );
    expect(new StateRepository(new FsAdapter(dir)).forget(LOJA)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-trigger-state',
        message:
          'triggers.json: triggers.revisao@/projetos/loja.armed: Invalid input: expected boolean, received undefined',
      },
    });
  });
});
