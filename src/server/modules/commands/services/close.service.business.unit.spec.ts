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
import { CloseService } from './close.service';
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

/**
 * Os comandos `bg-t1` (do chat `c1`), `bg-t2` (do `c2`, que já terminou) e `bg-t3` (do `c3`), com o
 * supervisor de mentira.
 */
async function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-commands-close-'));
  roots.push(dir);
  const supervisor = new ScriptedMock();
  const background = new BackgroundRepository();
  const start = new StartService(background, supervisor, new GitMock([]), {
    limits: new LimitsRepository(new FsAdapter(dir)),
    clock: new FixedMock(),
  });
  await start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
  await start.execute({ chat: 'c2', command: 'pnpm build', home: '/work' });
  await start.execute({ chat: 'c3', command: 'pnpm watch', home: '/work' });
  supervisor.spawned[1]?.finish(0);
  await settle();
  return { supervisor, background, close: new CloseService(background) };
}

describe('CloseService', () => {
  test('[CLOS1-BUS-U01] the chats that leave have their commands stopped, whole groups, and gone from the list; the others keep theirs', async () => {
    const w = await world();
    expect(await w.close.execute(['c1', 'c2'])).toBe(1);
    expect(w.supervisor.spawned.map((spawned) => spawned.stopped)).toStrictEqual([
      true,
      false,
      false,
    ]);
    expect(w.background.ids()).toStrictEqual(['bg-t3']);
  });

  test('[CLOS1-BUS-U02] without chats (the server stopping), every command is stopped and the list is empty', async () => {
    const w = await world();
    expect(await w.close.execute()).toBe(2);
    expect(w.supervisor.spawned.map((spawned) => spawned.stopped)).toStrictEqual([
      true,
      false,
      true,
    ]);
    expect(w.background.ids()).toStrictEqual([]);
  });
});
