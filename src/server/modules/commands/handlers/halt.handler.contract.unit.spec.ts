import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { commandsContract } from '../../../../shared/contracts/commands.contract';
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

describe('HaltHandler (contract)', () => {
  test('[HALT0-CTR-U01] serves the halt operation of the commands contract', () => {
    expect(world().halt.contract).toBe(commandsContract.halt);
  });

  test('[HALT0-CTR-U02] the stopped command comes back as the output of the contract', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    const answer = await dispatch(w.halt, { id: 'bg-t1' });
    expect(commandsContract.halt.output.safeParse(answer.ok && answer.value).success).toBe(true);
  });

  test('[HALT0-CTR-U03] an unknown id comes back through the IPC as the not-found error, with its code', async () => {
    expect(await dispatch(world().halt, { id: 'bg-zz' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhum comando em background bg-zz nesta máquina.' },
    });
  });
});
