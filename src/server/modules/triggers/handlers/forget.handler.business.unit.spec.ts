import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { StateRepository } from '../repositories/state.repository';
import { ForgetService } from '../services/forget.service';
import { ForgetHandler } from './forget.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-forget-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const AT = '2026-12-01T08:00:00.000Z';

/** O estado dos gatilhos numa pasta privada e o handler. */
function world() {
  const state = new StateRepository(new FsAdapter(folder()));
  return { state, forget: new ForgetHandler(new ForgetService(state)) };
}

describe('ForgetHandler', () => {
  test('[TGFGTH-BUS-U01] with nothing of the folder, it says none was forgotten', async () => {
    const w = world();
    expect(await dispatch(w.forget, { project: LOJA })).toStrictEqual({
      ok: true,
      value: { project: LOJA, forgotten: 0 },
    });
  });

  test('[TGFGTH-BUS-U02] forgets the state of this machine of the triggers of exactly that folder', async () => {
    const w = world();
    w.state.arm(LOJA, 'revisao', true, AT);
    w.state.arm(LOJA, 'varredura', false, AT);
    w.state.arm('/projetos/loja-2', 'revisao', true, AT);
    expect(await dispatch(w.forget, { project: LOJA })).toStrictEqual({
      ok: true,
      value: { project: LOJA, forgotten: 2 },
    });
    expect(w.state.read(LOJA, 'revisao')).toStrictEqual({ ok: true, value: null });
    expect(w.state.read('/projetos/loja-2', 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: AT, runs: [] },
    });
  });
});
