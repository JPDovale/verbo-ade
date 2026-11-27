import { describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { TurnsRepository } from '../repositories/turns.repository';
import { SeenService } from '../services/seen.service';
import { SeenHandler } from './seen.handler';

describe('SeenHandler (contract)', () => {
  test('[CHSENH-CTR-U01] serves the seen operation of the chats contract', () => {
    expect(new SeenHandler(new SeenService(new TurnsRepository())).contract).toBe(
      chatsContract.seen,
    );
  });

  test('[CHSENH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(new SeenHandler(new SeenService(new TurnsRepository())), { id: 'c1' }),
    ).toStrictEqual({ ok: true, value: { id: 'c1', seen: false } });
  });
});
