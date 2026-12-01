import { describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { TurnsRepository } from '../repositories/turns.repository';
import { ActivityService } from '../services/activity.service';
import { ActivityHandler } from './activity.handler';

describe('ActivityHandler (contract)', () => {
  test('[CHACTH-CTR-U01] serves the activity operation of the chats contract', () => {
    expect(new ActivityHandler(new ActivityService(new TurnsRepository())).contract).toBe(
      chatsContract.activity,
    );
  });

  test('[CHACTH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.finish('c1');
    expect(await dispatch(new ActivityHandler(new ActivityService(turns)), {})).toStrictEqual({
      ok: true,
      value: { working: [], asking: [], approving: [], unread: ['c1'] },
    });
  });
});
