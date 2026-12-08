import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Turn } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { LanesRepository } from '../../commands/repositories/lanes.repository';
import { SettingsRepository } from '../../commands/repositories/settings.repository';
import { GateService } from '../../commands/services/gate.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { ConverseService } from './converse.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-05T10:00:00.000Z';
const ACCOUNT = { home: '/accounts/main', apiKey: undefined };

/** Outro turno, que já roda um comando da fila do projeto. */
const OCCUPANT = { id: 'x', command: 'vitest', cwd: '/work', since: NOW };

const TURN: Turn = {
  prompt: 'Rode os testes',
  images: [],
  cwd: '/work',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  session: undefined,
  mcp: [],
  onStop: () => {},
  ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
};

/**
 * Um projeto que põe o `vitest` na fila, com a única vaga tomada por outro turno, e o harness que
 * roda `vitest` uma vez no turno.
 */
function world() {
  const repo = mkdtempSync(join(tmpdir(), 'verbo-chats-converse-'));
  roots.push(repo);
  mkdirSync(join(repo, '.verbo'));
  writeFileSync(join(repo, '.verbo', 'commands.yaml'), 'queued: [vitest]\n');
  const lanes = new LanesRepository();
  void lanes.enter(repo, 'other/x', OCCUPANT, 1);
  const gates = new GateService(
    new SettingsRepository(new FsAdapter('/')),
    lanes,
    new FixedMock(NOW),
  );
  const harness = new HarnessMock({
    commands: [{ id: 'c1', command: 'npx vitest run', cwd: repo }],
  });
  const runtimes = new RuntimeService(harness, new HarnessMock({ harness: 'codex' }));
  return { repo, lanes, harness, converse: new ConverseService(runtimes, gates), runtimes };
}

/** Um turno do chat no projeto (ou sem projeto). */
function run(project?: string) {
  return {
    provider: 'claude-code' as const,
    project,
    account: ACCOUNT,
    turn: TURN,
    emit: () => {},
  };
}

/** Anota quando a promessa resolve. */
function track(promise: Promise<unknown>, done: string[]): void {
  void promise.then(() => done.push('done'));
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('ConverseService', () => {
  test('[CHCVRS-BUS-U01] each shell command of the turn goes through the queue of the project of the chat, and waits for a free slot', async () => {
    const w = world();
    const done: string[] = [];
    const outcome = w.converse.execute(run(w.repo));
    track(outcome, done);
    await flush();
    expect([done, w.lanes.view(w.repo)]).toStrictEqual([
      [],
      {
        running: [OCCUPANT],
        waiting: [{ id: 'c1', command: 'npx vitest run', cwd: w.repo, since: NOW }],
      },
    ]);
    w.lanes.leave(w.repo, 'other/x', 1);
    expect(await outcome).toStrictEqual({ ok: true, value: { session: 'session-1', ok: true } });
    expect(w.lanes.view(w.repo)).toStrictEqual({ running: [], waiting: [] });
  });

  test('[CHCVRS-BUS-U02] a chat without a project, or without the queue, runs the turn as it came', async () => {
    const w = world();
    const outcome = { ok: true, value: { session: 'session-1', ok: true } };
    expect(await w.converse.execute(run())).toStrictEqual(outcome);
    expect(await new ConverseService(w.runtimes).execute(run(w.repo))).toStrictEqual(outcome);
    expect(w.lanes.view(w.repo)).toStrictEqual({ running: [OCCUPANT], waiting: [] });
    expect(w.harness.calls.map((call) => call.method)).toStrictEqual(['converse', 'converse']);
  });

  test('[CHCVRS-BUS-U03] the turn frees the other folders of the context it reaches and tells the agent which they are: the clones in the folder of the project, their worktrees in a copy, none in a folder without context', async () => {
    const w = world();
    const reached: Record<string, { name: string; path: string }[]> = {
      [w.repo]: [
        { name: 'api', path: '/repos/api' },
        { name: 'web', path: '/repos/web' },
      ],
      '/sandboxes/loja-1': [{ name: 'api', path: '/sandboxes/api-1' }],
    };
    const converse = new ConverseService(w.runtimes, undefined, {
      execute: (_project, cwd) => Promise.resolve({ ok: true, value: reached[cwd] ?? [] }),
    });
    await converse.execute({ ...run(w.repo), turn: { ...TURN, cwd: w.repo, instructions: 'Ag.' } });
    await converse.execute({ ...run(w.repo), turn: { ...TURN, cwd: '/sandboxes/loja-1' } });
    await converse.execute({ ...run(w.repo), turn: { ...TURN, cwd: '/sandboxes/solta' } });
    expect(
      w.harness.calls.map((call) => [call.turn?.folders, call.turn?.instructions]),
    ).toStrictEqual([
      [
        ['/repos/api', '/repos/web'],
        [
          'Ag.',
          '## As pastas do contexto\nEste projeto agrupa outros repositórios, que você também pode ler e editar (cada um com o git dele):\n- api: `/repos/api`\n- web: `/repos/web`',
        ].join('\n\n'),
      ],
      [
        ['/sandboxes/api-1'],
        '## As pastas do contexto\nEste projeto agrupa outros repositórios, que você também pode ler e editar (cada um com o git dele):\n- api: `/sandboxes/api-1`',
      ],
      [undefined, undefined],
    ]);
  });
});
