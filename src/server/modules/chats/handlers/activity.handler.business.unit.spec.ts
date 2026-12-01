import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { ActivityService } from '../services/activity.service';
import { ActivityHandler } from './activity.handler';

describe('ActivityHandler', () => {
  test('[CHACTH-BUS-U01] answers what the chats are doing through the service', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    expect(await new ActivityHandler(new ActivityService(turns)).handle({})).toStrictEqual({
      ok: true,
      value: { working: ['c1'], asking: [], approving: [], unread: [] },
    });
  });
});
