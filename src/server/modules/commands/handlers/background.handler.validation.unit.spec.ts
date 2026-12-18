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

/** O comando `bg-t<n>` do chat `c1`, como começou. */
function running(n: number, command = 'pnpm dev') {
  return {
    id: `bg-t${String(n)}`,
    chat: 'c1',
    command,
    cwd: '/work',
    startedAt: AT,
    status: 'running',
    code: null,
  };
}

describe('BackgroundHandler (validation)', () => {
  test('[BACK0-VAL-U01] refuses an input without the chat', async () => {
    expect(await dispatch(world().listing, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'chat: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[BACK0-VAL-U02] refuses a chat that is not a text', async () => {
    expect(await dispatch(world().listing, { chat: 7 })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'chat: Invalid input: expected string, received number',
      },
    });
  });

  test('[BACK0-VAL-U03] refuses a key the contract does not have, and answers nothing', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    expect(await dispatch(w.listing, { chat: 'c1', all: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "all"' },
    });
    expect(await dispatch(w.listing, { chat: 'c1' })).toStrictEqual({
      ok: true,
      value: { commands: [running(1)] },
    });
  });
});
