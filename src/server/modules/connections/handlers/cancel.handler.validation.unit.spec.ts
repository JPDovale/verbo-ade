import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LoginsRepository } from '../repositories/logins.repository';
import { CancelService } from '../services/cancel.service';
import { CancelHandler } from './cancel.handler';

function handler(): CancelHandler {
  return new CancelHandler(new CancelService(new LoginsRepository()));
}

describe('CancelHandler (validation)', () => {
  test('[CNCANH-VAL-U01] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(handler(), { id: 'claude_code' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNCANH-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(), { account: 'claude-code-pessoal' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'id: Invalid input: expected string, received undefined; (raiz): Unrecognized key: "account"',
      },
    });
  });

  test('[CNCANH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { id: 'claude-code-pessoal', force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
  });
});
