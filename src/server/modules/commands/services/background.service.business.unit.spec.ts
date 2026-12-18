import { describe, expect, test } from 'vitest';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import { BackgroundRepository } from '../repositories/background.repository';
import { BackgroundService } from './background.service';

/** Um processo de mentira, que nunca termina. */
const PROCESS: Supervised = {
  onOutput: () => {},
  stop: () => Promise.resolve(),
  exit: new Promise<number | null>(() => {}),
  expired: () => false,
  pid: 1001,
};

/** Um comando rodando do chat dado. */
function running(id: string, chat: string) {
  return {
    id,
    chat,
    command: 'pnpm dev',
    cwd: '/work',
    startedAt: '2026-12-17T10:00:00.000Z',
    status: 'running',
    code: null,
  } as const;
}

describe('BackgroundService', () => {
  test('[BACK3-BUS-U01] the commands of the chat, newest first, without those of other chats', () => {
    const background = new BackgroundRepository();
    background.add(running('bg-1', 'c1'), PROCESS);
    background.add(running('bg-2', 'c2'), PROCESS);
    background.add(running('bg-3', 'c1'), PROCESS);
    expect(new BackgroundService(background).execute('c1')).toStrictEqual([
      running('bg-3', 'c1'),
      running('bg-1', 'c1'),
    ]);
  });

  test('[BACK3-BUS-U02] a chat without commands has an empty list', () => {
    expect(new BackgroundService(new BackgroundRepository()).execute('c1')).toStrictEqual([]);
  });
});
