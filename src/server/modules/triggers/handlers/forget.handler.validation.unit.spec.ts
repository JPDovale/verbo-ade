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

const AT = '2026-12-01T08:00:00.000Z';

/** O estado dos gatilhos numa pasta privada e o handler. */
function world() {
  const state = new StateRepository(new FsAdapter(folder()));
  return { state, forget: new ForgetHandler(new ForgetService(state)) };
}

describe('ForgetHandler (validation)', () => {
  test('[TGFGTH-VAL-U01] refuses a folder that is not an absolute path, and forgets nothing', async () => {
    const w = world();
    w.state.arm('/projetos/loja', 'revisao', true, AT);
    expect(await dispatch(w.forget, { project: 'projetos/loja' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'project: Use o caminho absoluto da pasta do projeto.',
      },
    });
    expect(w.state.read('/projetos/loja', 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: AT, runs: [] },
    });
  });

  test('[TGFGTH-VAL-U02] refuses a request without the folder', async () => {
    expect(await dispatch(world().forget, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'project: Invalid input: expected string, received undefined',
      },
    });
  });
});
