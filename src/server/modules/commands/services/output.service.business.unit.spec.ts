import { describe, expect, test } from 'vitest';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import { BackgroundRepository } from '../repositories/background.repository';
import { OutputService } from './output.service';

/** Um processo de mentira, que nunca termina. */
const PROCESS: Supervised = {
  onOutput: () => {},
  stop: () => Promise.resolve(),
  exit: new Promise<number | null>(() => {}),
  expired: () => false,
  pid: 1001,
};

const COMMAND = {
  id: 'bg-1',
  chat: 'c1',
  command: 'pnpm dev',
  cwd: '/work',
  startedAt: '2026-12-17T10:00:00.000Z',
  status: 'running',
  code: null,
} as const;

/** O comando `bg-1` do chat `c1`, que já escreveu duas linhas. */
function world() {
  const background = new BackgroundRepository();
  background.add(COMMAND, PROCESS);
  background.append('bg-1', 'um\ndois\n');
  return { background, output: new OutputService(background) };
}

describe('OutputService', () => {
  test('[OUTP0-BUS-U01] the chat reads what its command wrote since the last read', () => {
    const w = world();
    expect(w.output.execute('c1', 'bg-1', false)).toStrictEqual({
      ok: true,
      value: { command: COMMAND, lines: ['um', 'dois'], partial: undefined, dropped: 0 },
    });
    w.background.append('bg-1', 'três\n');
    const read = w.output.execute('c1', 'bg-1', false);
    expect(read.ok && read.value.lines).toStrictEqual(['três']);
  });

  test('[OUTP0-BUS-U02] with all, everything kept comes back', () => {
    const w = world();
    w.output.execute('c1', 'bg-1', false);
    const read = w.output.execute('c1', 'bg-1', true);
    expect(read.ok && read.value.lines).toStrictEqual(['um', 'dois']);
  });

  test('[OUTP0-BUS-U03] a command of another chat is refused, and its reading does not move', () => {
    const w = world();
    expect(w.output.execute('c2', 'bg-1', false)).toStrictEqual({
      ok: false,
      error: { code: 'foreign', message: 'bg-1 não é um comando desta conversa.' },
    });
    const read = w.output.execute('c1', 'bg-1', false);
    expect(read.ok && read.value.lines).toStrictEqual(['um', 'dois']);
  });

  test('[OUTP0-BUS-U04] an id the machine does not know is not found', () => {
    expect(world().output.execute('c1', 'bg-9', false)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhum comando em background bg-9 nesta máquina.' },
    });
  });
});
