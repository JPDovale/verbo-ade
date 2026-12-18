import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { BackgroundRepository } from '../repositories/background.repository';
import { HaltService } from './halt.service';
import { StartService } from './start.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(done);
  });
}

const AT = '2026-12-17T10:00:00.000Z';
const LATER = '2026-12-17T10:05:00.000Z';

/** O comando `bg-t1` do chat `c1` rodando, com o supervisor de mentira. */
async function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-commands-halt-'));
  roots.push(dir);
  const supervisor = new ScriptedMock();
  const background = new BackgroundRepository();
  const clock = new FixedMock(AT);
  const start = new StartService(background, supervisor, new GitMock([]), {
    limits: new LimitsRepository(new FsAdapter(dir)),
    clock,
  });
  await start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
  clock.set(LATER);
  return { supervisor, background, halt: new HaltService(background, clock) };
}

const RUNNING = {
  id: 'bg-t1',
  chat: 'c1',
  command: 'pnpm dev',
  cwd: '/work',
  startedAt: AT,
  status: 'running',
  code: null,
};

describe('HaltService', () => {
  test('[HALT1-BUS-U01] the agent of the chat stops the whole group, and gets it stopped by the agent', async () => {
    const w = await world();
    expect(await w.halt.execute('bg-t1', { by: 'agent', chat: 'c1' })).toStrictEqual({
      ok: true,
      value: { ...RUNNING, status: 'stopped', code: null, endedAt: LATER, stoppedBy: 'agent' },
    });
    expect(w.supervisor.spawned[0]?.stopped).toBe(true);
  });

  test('[HALT1-BUS-U02] the person stops it from any chat, and it is stopped by the person', async () => {
    const w = await world();
    expect(await w.halt.execute('bg-t1', { by: 'person' })).toStrictEqual({
      ok: true,
      value: { ...RUNNING, status: 'stopped', code: null, endedAt: LATER, stoppedBy: 'person' },
    });
    expect(w.background.count()).toBe(0);
  });

  test('[HALT1-BUS-U03] one that already ended comes back as it is, without an error and without stopping anything', async () => {
    const w = await world();
    w.supervisor.spawned[0]?.finish(0);
    await settle();
    expect(await w.halt.execute('bg-t1', { by: 'agent', chat: 'c1' })).toStrictEqual({
      ok: true,
      value: { ...RUNNING, status: 'exited', code: 0, endedAt: LATER },
    });
    expect(w.supervisor.spawned[0]?.stopped).toBe(false);
  });

  test('[HALT1-BUS-U04] an id the machine does not know is not found', async () => {
    const w = await world();
    expect(await w.halt.execute('bg-zz', { by: 'person' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhum comando em background bg-zz nesta máquina.' },
    });
  });

  test('[HALT1-BUS-U05] the agent of another chat cannot stop it', async () => {
    const w = await world();
    expect(await w.halt.execute('bg-t1', { by: 'agent', chat: 'c2' })).toStrictEqual({
      ok: false,
      error: { code: 'foreign', message: 'bg-t1 não é um comando desta conversa.' },
    });
    expect(w.supervisor.spawned[0]?.stopped).toBe(false);
  });
});
