import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { StateRepository } from '../repositories/state.repository';
import { ForgetService } from './forget.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-forget-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const AT = '2026-12-01T08:00:00.000Z';
const RUN = { scheduled: AT, at: AT, late: false, manual: true, chat: 'c1' };

/** A pasta privada desta máquina, o estado dos gatilhos nela e o esquecimento. */
function world() {
  const dir = folder();
  const state = new StateRepository(new FsAdapter(dir));
  return { dir, state, forget: new ForgetService(state) };
}

describe('ForgetService', () => {
  test('[TGFGTS-BUS-U01] with nothing on this machine, it forgets none and writes nothing', () => {
    const w = world();
    expect(w.forget.execute(LOJA)).toStrictEqual({ ok: true, value: 0 });
    expect(existsSync(join(w.dir, 'triggers.json'))).toBe(false);
  });

  test('[TGFGTS-BUS-U02] it forgets the flag and the runs of every trigger of the folder', () => {
    const w = world();
    w.state.arm(LOJA, 'revisao', true, AT);
    w.state.record(LOJA, 'varredura', RUN);
    expect(w.forget.execute(LOJA)).toStrictEqual({ ok: true, value: 2 });
    expect(w.state.read(LOJA, 'revisao')).toStrictEqual({ ok: true, value: null });
    expect(w.state.read(LOJA, 'varredura')).toStrictEqual({ ok: true, value: null });
  });

  test('[TGFGTS-BUS-U03] the triggers of other folders stay, even one whose path starts or ends like it', () => {
    const w = world();
    w.state.arm(LOJA, 'revisao', true, AT);
    w.state.arm('/projetos/loja-2', 'revisao', true, AT);
    w.state.arm('/outro/projetos/loja', 'revisao', true, AT);
    w.state.arm('/projetos/blog', 'revisao', true, AT);
    expect(w.forget.execute(LOJA)).toStrictEqual({ ok: true, value: 1 });
    const kept = { ok: true, value: { armed: true, handled: AT, runs: [] } };
    expect(w.state.read('/projetos/loja-2', 'revisao')).toStrictEqual(kept);
    expect(w.state.read('/outro/projetos/loja', 'revisao')).toStrictEqual(kept);
    expect(w.state.read('/projetos/blog', 'revisao')).toStrictEqual(kept);
  });
});
