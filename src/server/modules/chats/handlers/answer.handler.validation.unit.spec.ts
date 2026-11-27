import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { TurnsRepository } from '../repositories/turns.repository';
import { AnswerService } from '../services/answer.service';
import { AnswerHandler } from './answer.handler';

describe('AnswerHandler (validation)', () => {
  test('[CHANSH-VAL-U01] refuses a decision the contract does not know', async () => {
    const handler = new AnswerHandler(new AnswerService(new TurnsRepository()));
    expect(
      await dispatch(handler, {
        id: 'c1',
        ask: 'ask-1',
        answer: { kind: 'permission', decision: 'maybe' },
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'answer.decision: Invalid option: expected one of "allow"|"always"|"deny"',
      },
    });
  });
});
