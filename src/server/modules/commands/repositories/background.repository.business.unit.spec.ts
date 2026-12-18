import { describe, expect, test } from 'vitest';
import type { BackgroundCommand } from '../../../../shared/schemas/command.schema';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { BackgroundRepository } from './background.repository';

/** Um processo de mentira: nunca termina sozinho, e parar não faz nada. */
const PROCESS: Supervised = {
  onOutput: () => {},
  stop: () => Promise.resolve(),
  exit: new Promise<number | null>(() => {}),
  expired: () => false,
  pid: 1001,
};

const AT = '2026-12-17T10:00:00.000Z';
const LATER = '2026-12-17T10:05:00.000Z';

/** Um comando rodando, do chat dado. */
function running(id: string, chat = 'c1'): BackgroundCommand {
  return {
    id,
    chat,
    command: 'pnpm dev',
    cwd: '/work',
    startedAt: AT,
    status: 'running',
    code: null,
  };
}

/** O registro com um comando `bg-1` do chat `c1`. */
function world() {
  const transport = new RecordedMock();
  const background = new BackgroundRepository(transport);
  background.add(running('bg-1'), PROCESS);
  return { transport, background };
}

describe('BackgroundRepository', () => {
  test('[BACK1-BUS-U01] keeps a command and gives it back by id, in the list of its chat and in the count of the machine', () => {
    const { background } = world();
    background.add(running('bg-2', 'c2'), PROCESS);
    expect(background.find('bg-1')).toStrictEqual(running('bg-1'));
    expect(background.running('bg-1')).toBe(PROCESS);
    expect(background.list('c1')).toStrictEqual([running('bg-1')]);
    expect(background.list('c9')).toStrictEqual([]);
    expect([background.count(), background.ids(), background.ids(['c2'])]).toStrictEqual([
      2,
      ['bg-1', 'bg-2'],
      ['bg-2'],
    ]);
  });

  test('[BACK1-BUS-U02] the lines of the output come back, stdout and stderr together, in order', () => {
    const { background } = world();
    background.append('bg-1', 'pronto\nouvindo na 5173\n');
    background.append('bg-1', 'aviso: lento\n');
    expect(background.read('bg-1', false)).toStrictEqual({
      command: running('bg-1'),
      lines: ['pronto', 'ouvindo na 5173', 'aviso: lento'],
      partial: undefined,
      dropped: 0,
    });
  });

  test('[BACK1-BUS-U03] each read gives only what arrived since the last one, and nothing new is an empty list', () => {
    const { background } = world();
    background.append('bg-1', 'um\n');
    expect(background.read('bg-1', false)?.lines).toStrictEqual(['um']);
    background.append('bg-1', 'dois\n');
    expect(background.read('bg-1', false)?.lines).toStrictEqual(['dois']);
    expect(background.read('bg-1', false)?.lines).toStrictEqual([]);
  });

  test('[BACK1-BUS-U04] with all, everything kept comes back, even what was already read', () => {
    const { background } = world();
    background.append('bg-1', 'um\ndois\n');
    background.read('bg-1', false);
    expect(background.read('bg-1', true)?.lines).toStrictEqual(['um', 'dois']);
  });

  test('[BACK1-BUS-U05] the 1001st line drops the first, and the read says how many left before being read', () => {
    const { background } = world();
    const lines = Array.from({ length: 1001 }, (_, index) => `linha ${String(index)}`);
    background.append('bg-1', `${lines.join('\n')}\n`);
    const read = background.read('bg-1', false);
    expect([read?.lines.length, read?.lines[0], read?.lines.at(-1), read?.dropped]).toStrictEqual([
      1000,
      'linha 1',
      'linha 1000',
      1,
    ]);
    expect(background.read('bg-1', true)?.dropped).toBe(1);
  });

  test('[BACK1-BUS-U06] a last piece without a line break comes as an incomplete line and again, whole, once it ends', () => {
    const { background } = world();
    background.append('bg-1', 'um\ncompil');
    expect(background.read('bg-1', false)).toStrictEqual({
      command: running('bg-1'),
      lines: ['um'],
      partial: 'compil',
      dropped: 0,
    });
    background.append('bg-1', 'ando…\r\n');
    expect(background.read('bg-1', false)).toStrictEqual({
      command: running('bg-1'),
      lines: ['compilando…'],
      partial: undefined,
      dropped: 0,
    });
  });

  test('[BACK1-BUS-U07] the terminal colors leave the lines, even split between two pieces', () => {
    const { background } = world();
    background.append('bg-1', '\u001b[32mpronto\u001b[');
    background.append('bg-1', '0m em 2s\n');
    expect(background.read('bg-1', false)?.lines).toStrictEqual(['pronto em 2s']);
  });

  test('[BACK1-BUS-U08] a line longer than 2000 characters is cut there, with an ellipsis', () => {
    const { background } = world();
    background.append('bg-1', `${'x'.repeat(2500)}\n`);
    expect(background.read('bg-1', false)?.lines).toStrictEqual([`${'x'.repeat(2000)}…`]);
  });

  test('[BACK1-BUS-U09] a command that ends by itself is exited with its code, and leaves the count', () => {
    const { background } = world();
    const ended = { ...running('bg-1'), status: 'exited', code: 0, endedAt: LATER };
    expect(background.finish('bg-1', 0, LATER)).toStrictEqual(ended);
    expect([background.find('bg-1'), background.running('bg-1'), background.count()]).toStrictEqual(
      [ended, undefined, 0],
    );
  });

  test('[BACK1-BUS-U10] a command asked to stop ends stopped by whoever asked, and one already ended stays as it was', () => {
    const { background } = world();
    background.stopping('bg-1', 'person');
    const stopped = {
      ...running('bg-1'),
      status: 'stopped',
      code: null,
      endedAt: LATER,
      stoppedBy: 'person',
    };
    expect(background.finish('bg-1', null, LATER)).toStrictEqual(stopped);
    background.stopping('bg-1', 'agent');
    expect(background.finish('bg-1', 0, AT)).toStrictEqual(stopped);
    expect(background.finish('nada', 0, AT)).toBe(undefined);
  });

  test('[BACK1-BUS-U11] the machine keeps the 50 most recently ended commands, the oldest leaves first', () => {
    const background = new BackgroundRepository();
    const ids = Array.from({ length: 51 }, (_, index) => `bg-${String(index)}`);
    ids.forEach((id) => background.add(running(id), PROCESS));
    ids.toReversed().forEach((id) => background.finish(id, 0, LATER));
    const kept = background.ids();
    expect([kept.length, kept.includes('bg-50'), kept.includes('bg-49')]).toStrictEqual([
      50,
      false,
      true,
    ]);
  });

  test('[BACK1-BUS-U12] a forgotten command leaves the list, and reading it is nothing', () => {
    const { background } = world();
    background.forget('bg-1');
    expect([
      background.list('c1'),
      background.read('bg-1', false),
      background.count(),
    ]).toStrictEqual([[], undefined, 0]);
  });

  test('[BACK1-BUS-U13] the clients are told when a command of the chat starts, ends or leaves, not at each line', () => {
    const { transport, background } = world();
    background.append('bg-1', 'um\n');
    background.finish('bg-1', 1, LATER);
    background.forget('bg-1');
    expect(transport.published).toStrictEqual([
      { name: 'commands:background', data: { chat: 'c1' } },
      { name: 'commands:background', data: { chat: 'c1' } },
      { name: 'commands:background', data: { chat: 'c1' } },
    ]);
  });
});
