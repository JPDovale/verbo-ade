import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LoginsRepository } from '../repositories/logins.repository';
import { AnswerService } from '../services/answer.service';
import { AnswerHandler } from './answer.handler';

function handler(): AnswerHandler {
  return new AnswerHandler(new AnswerService(new LoginsRepository()));
}

describe('AnswerHandler (validation)', () => {
  test('[CNANSH-VAL-U01] refuses a code that is only blanks', async () => {
    expect(await dispatch(handler(), { id: 'claude-code-pessoal', code: '  \n' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'code: Too small: expected string to have >=1 characters',
      },
    });
  });

  test('[CNANSH-VAL-U02] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(handler(), { id: 'claude_code', code: 'abc' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNANSH-VAL-U03] refuses an input without the code', async () => {
    expect(await dispatch(handler(), { id: 'claude-code-pessoal' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'code: Invalid input: expected string, received undefined',
      },
    });
  });
});
