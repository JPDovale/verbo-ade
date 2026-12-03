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
      value: { handled: '2026-12-01T09:00:00.000Z', runs: [] },
    });
    expect(state.read(LOJA, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: '2026-12-01T09:00:00.000Z', runs: [] },
    });
    expect(JSON.parse(readFileSync(join(dir, 'triggers.json'), 'utf8'))).toStrictEqual({
      version: 1,
      triggers: { 'revisao@/projetos/loja': { handled: '2026-12-01T09:00:00.000Z', runs: [] } },
    });
  });

  test('[TGSTAR-BUS-U03] the first run also marks its slot as handled, the newest run comes first', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const first = runOf('2026-12-01T09:00:00.000Z', 'c1');
    const second = runOf('2026-12-02T09:00:00.000Z', 'c2');
    expect(state.record(LOJA, 'revisao', first)).toStrictEqual({
      ok: true,
      value: { handled: '2026-12-01T09:00:00.000Z', runs: [first] },
    });
    expect(state.record(LOJA, 'revisao', second)).toStrictEqual({
      ok: true,
      value: { handled: '2026-12-01T09:00:00.000Z', runs: [second, first] },
    });
  });

  test('[TGSTAR-BUS-U04] handling a new slot keeps the runs', () => {
    const state = new StateRepository(new FsAdapter(folder()));
    const run = runOf('2026-12-01T09:00:00.000Z', 'c1');
    state.record(LOJA, 'revisao', run);
    expect(state.handle(LOJA, 'revisao', '2026-12-02T09:00:00.000Z')).toStrictEqual({
      ok: true,
      value: { handled: '2026-12-02T09:00:00.000Z', runs: [run] },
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
      value: { handled: '2026-12-01T09:00:00.000Z', runs: runs.toReversed().slice(0, 20) },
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
    expect(state.forget(LOJA, 'revisao')).toStrictEqual({ ok: true, value: true });
    expect(state.read(LOJA, 'revisao')).toStrictEqual({ ok: true, value: null });
    expect(state.read('/projetos/blog', 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: '2026-12-01T10:00:00.000Z', runs: [] },
    });
  });

  test('[TGSTAR-BUS-U08] a file out of the format is an error that names it', () => {
    const dir = folder();
    writeFileSync(join(dir, 'triggers.json'), '{"version":2,"triggers":{}}');
    expect(new StateRepository(new FsAdapter(dir)).read(LOJA, 'revisao')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-trigger-state',
        message: 'triggers.json: version: Invalid input: expected 1',
      },
    });
  });
});
