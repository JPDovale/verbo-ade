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

describe('HaltHandler', () => {
  test('[HALT0-BUS-U01] the person stops the command, the whole group, and gets it stopped by the person', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    expect(await dispatch(w.halt, { id: 'bg-t1' })).toStrictEqual({
      ok: true,
      value: { ...running(1), status: 'stopped', code: null, endedAt: AT, stoppedBy: 'person' },
    });
    expect(w.supervisor.spawned[0]?.stopped).toBe(true);
  });

  test('[HALT0-BUS-U02] an id the machine does not know is not found', async () => {
    expect(await dispatch(world().halt, { id: 'bg-zz' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhum comando em background bg-zz nesta máquina.' },
    });
  });
});
