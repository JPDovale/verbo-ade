import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { triggersContract } from '../../../../shared/contracts/triggers.contract';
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

/** O estado dos gatilhos numa pasta privada e o handler. */
function world() {
  const state = new StateRepository(new FsAdapter(folder()));
  return { state, forget: new ForgetHandler(new ForgetService(state)) };
}

describe('ForgetHandler (contract)', () => {
  test('[TGFGTH-CTR-U01] serves the forget operation of the triggers contract', () => {
    expect(world().forget.contract).toBe(triggersContract.forget);
  });

  test('[TGFGTH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    w.state.arm(LOJA, 'revisao', true, '2026-12-01T08:00:00.000Z');
    expect(await dispatch(w.forget, { project: LOJA })).toStrictEqual({
      ok: true,
      value: { project: LOJA, forgotten: 1 },
    });
  });
});
