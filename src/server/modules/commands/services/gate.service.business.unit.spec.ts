import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import type { TurnCommands } from '../../../../shared/schemas/command.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LanesRepository } from '../repositories/lanes.repository';
import { SettingsRepository } from '../repositories/settings.repository';
import { GateService } from './gate.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-05T10:00:00.000Z';

/** Escreve o `.verbo/commands.yaml` do projeto. */
function configure(repo: string, text: string): void {
  mkdirSync(join(repo, '.verbo'), { recursive: true });
  writeFileSync(join(repo, '.verbo', 'commands.yaml'), text);
}

/** Um projeto com a fila `text`, as filas na memória, o relógio e o portão. */
function world(text: string) {
  const repo = mkdtempSync(join(tmpdir(), 'verbo-commands-gate-'));
  roots.push(repo);
  configure(repo, text);
  const lanes = new LanesRepository();
  const clock = new FixedMock(NOW);
  return {
    repo,
    lanes,
    clock,
    gates: new GateService(new SettingsRepository(new FsAdapter('/')), lanes, clock),
  };
}

/** A fila de comandos de um turno no projeto. */
function turnIn(gates: GateService, repo: string): TurnCommands {
  const turn = gates.execute(repo);
  assert(turn !== undefined, 'sem fila no projeto');
  return turn;
}

/** Um comando de shell do agente. */
function shell(id: string, command: string, cwd = '/work') {
  return { id, command, cwd };
}

/** Anota o nome quando o comando pode rodar. */
function track(entered: Promise<void>, order: string[], name: string): void {
  void entered.then(() => order.push(name));
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('GateService', () => {
  test('[CMGATS-BUS-U01] a chat without a project has no queue', () => {
    expect(world('queued: [vitest]\n').gates.execute()).toBe(undefined);
  });

  test('[CMGATS-BUS-U02] a command that matches a pattern waits its turn, one that does not runs at once and is not listed', async () => {
    const w = world('queued: [vitest]\n');
    const first = turnIn(w.gates, w.repo);
    const second = turnIn(w.gates, w.repo);
    const order: string[] = [];
    track(first.gate.before(shell('a', 'npx vitest run')), order, 'a');
    track(second.gate.before(shell('a', 'pnpm vitest --run')), order, 'b');
    await flush();
    await second.gate.before(shell('c', 'git status'));
    expect(order).toStrictEqual(['a']);
    expect(w.lanes.view(w.repo)).toStrictEqual({
      running: [{ ...shell('a', 'npx vitest run'), since: NOW }],
      waiting: [{ ...shell('a', 'pnpm vitest --run'), since: NOW }],
    });
    first.gate.after('a');
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    second.gate.after('c');
    second.gate.after('a');
    expect(w.lanes.view(w.repo)).toStrictEqual({ running: [], waiting: [] });
  });

  test('[CMGATS-BUS-U03] a pattern is a piece of the command, with * for anything and every other character literal', async () => {
    const w = world('concurrency: 5\nqueued: ["pnpm *test", "make (all)", "a.b"]\n');
    const turn = turnIn(w.gates, w.repo);
    await turn.gate.before(shell('1', 'cd app && pnpm -F web test --run'));
    await turn.gate.before(shell('2', 'make (all) -j4'));
    await turn.gate.before(shell('3', 'make all'));
    await turn.gate.before(shell('4', 'axb'));
    await turn.gate.before(shell('5', 'run a.b'));
    expect(w.lanes.view(w.repo).running.map((command) => command.id)).toStrictEqual([
      '1',
      '2',
      '5',
    ]);
  });

  test('[CMGATS-BUS-U04] the end of the turn releases what it still holds, running or waiting', async () => {
    const w = world('queued: [vitest]\n');
    const holder = turnIn(w.gates, w.repo);
    const other = turnIn(w.gates, w.repo);
    const order: string[] = [];
    track(holder.gate.before(shell('a', 'vitest')), order, 'a');
    track(other.gate.before(shell('b', 'vitest')), order, 'b');
    await flush();
    other.close();
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(w.lanes.view(w.repo)).toStrictEqual({
      running: [{ ...shell('a', 'vitest'), since: NOW }],
      waiting: [],
    });
    holder.close();
    holder.gate.after('a');
    expect(w.lanes.view(w.repo)).toStrictEqual({ running: [], waiting: [] });
  });

  test('[CMGATS-BUS-U05] the queue is read again at every command: a change is worth from the next one on', async () => {
    const w = world('queued: [vitest]\n');
    const turn = turnIn(w.gates, w.repo);
    const order: string[] = [];
    track(turn.gate.before(shell('a', 'vitest')), order, 'a');
    configure(w.repo, 'concurrency: 2\nqueued: [vitest, playwright]\n');
    w.clock.set('2026-12-05T10:05:00.000Z');
    track(turn.gate.before(shell('b', 'playwright test')), order, 'b');
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(w.lanes.view(w.repo).running.map((command) => command.since)).toStrictEqual([
      NOW,
      '2026-12-05T10:05:00.000Z',
    ]);
  });

  test('[CMGATS-BUS-U06] a queue that cannot be read lets every command run', async () => {
    const w = world('concurrency: zero\n');
    const turn = turnIn(w.gates, w.repo);
    await turn.gate.before(shell('a', 'vitest'));
    await turn.gate.before(shell('b', 'vitest'));
    turn.gate.after('a');
    expect(w.lanes.view(w.repo)).toStrictEqual({ running: [], waiting: [] });
  });
});
