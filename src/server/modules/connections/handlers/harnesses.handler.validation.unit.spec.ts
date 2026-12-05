import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { HarnessesService } from '../services/harnesses.service';
import { RuntimeService } from '../services/runtime.service';
import { HarnessesHandler } from './harnesses.handler';

function handler(): HarnessesHandler {
  return new HarnessesHandler(
    new HarnessesService(
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
  );
}

describe('HarnessesHandler (validation)', () => {
  test('[CNHRNH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { provider: 'codex' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "provider"' },
    });
  });

  test('[CNHRNH-VAL-U02] refuses a missing input', async () => {
    expect(await dispatch(handler(), null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
  });
});
