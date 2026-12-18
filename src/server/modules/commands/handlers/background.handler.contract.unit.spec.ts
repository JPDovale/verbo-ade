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

describe('BackgroundHandler (contract)', () => {
  test('[BACK0-CTR-U01] serves the background operation of the commands contract', () => {
    expect(world().listing.contract).toBe(commandsContract.background);
  });

  test('[BACK0-CTR-U02] the commands come back through the IPC as the output of the contract', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    const answer = await dispatch(w.listing, { chat: 'c1' });
    expect(answer).toStrictEqual({ ok: true, value: { commands: [running(1)] } });
    expect(commandsContract.background.output.safeParse(answer.ok && answer.value).success).toBe(
      true,
    );
  });
});
