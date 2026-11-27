import { describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { TurnsRepository } from '../repositories/turns.repository';
import { AnswerService } from '../services/answer.service';
import { AnswerHandler } from './answer.handler';

describe('AnswerHandler (contract)', () => {
  test('[CHANSH-CTR-U01] serves the answer operation of the chats contract', () => {
    expect(new AnswerHandler(new AnswerService(new TurnsRepository())).contract).toBe(
      chatsContract.answer,
    );
  });

  test('[CHANSH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new AnswerHandler(new AnswerService(new TurnsRepository()));
    expect(
      await dispatch(handler, {
        id: 'c1',
        ask: 'ask-1',
        answer: { kind: 'permission', decision: 'allow' },
      }),
    ).toStrictEqual({ ok: true, value: { id: 'c1', answered: false } });
  });
});
