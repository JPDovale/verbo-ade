import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { BackgroundRepository } from '../repositories/background.repository';
import { BackgroundService } from '../services/background.service';
import { HaltService } from '../services/halt.service';
import { StartService } from '../services/start.service';
import { BackgroundHandler } from './background.handler';
import { HaltHandler } from './halt.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-12-17T10:00:00.000Z';

/** Os comandos em background da máquina, com o supervisor de mentira, e os handlers da lista e do parar. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-commands-background-'));
  roots.push(dir);
  const supervisor = new ScriptedMock();
  const background = new BackgroundRepository();
  const clock = new FixedMock(AT);
  const start = new StartService(background, supervisor, new GitMock([]), {
    limits: new LimitsRepository(new FsAdapter(dir)),
    clock,
  });
  return {
    supervisor,
    start,
    listing: new BackgroundHandler(new BackgroundService(background)),
    halt: new HaltHandler(new HaltService(background, clock)),
  };
}

describe('HaltHandler (validation)', () => {
  test('[HALT0-VAL-U01] refuses an input without the id, and stops nothing', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    expect(await dispatch(w.halt, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
    expect(w.supervisor.spawned[0]?.stopped).toBe(false);
  });

  test('[HALT0-VAL-U02] refuses an id that is not a text, or empty', async () => {
    const w = world();
    expect([await dispatch(w.halt, { id: 1 }), await dispatch(w.halt, { id: '' })]).toStrictEqual([
      {
        ok: false,
        error: {
          code: 'invalid-input',
          message: 'id: Invalid input: expected string, received number',
        },
      },
      {
        ok: false,
        error: {
          code: 'invalid-input',
          message: 'id: Too small: expected string to have >=1 characters',
        },
      },
    ]);
  });

  test('[HALT0-VAL-U03] refuses a key the contract does not have', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    expect(await dispatch(w.halt, { id: 'bg-t1', by: 'agent' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "by"' },
    });
    expect(w.supervisor.spawned[0]?.stopped).toBe(false);
  });
});
