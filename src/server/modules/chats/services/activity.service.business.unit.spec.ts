import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { ActivityService } from './activity.service';

describe('ActivityService', () => {
  test('[CHACTS-BUS-U01] what the chats are doing: working, asking, and finished unseen', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.start('c2');
    void turns.ask('c2', { kind: 'permission', tool: 'Bash', input: 'ls' });
    turns.start('c3');
    turns.finish('c3');
    expect(new ActivityService(turns).execute()).toStrictEqual({
      ok: true,
      value: { working: ['c1'], asking: ['c2'], approving: ['c2'], unread: ['c3'] },
    });
  });
});
