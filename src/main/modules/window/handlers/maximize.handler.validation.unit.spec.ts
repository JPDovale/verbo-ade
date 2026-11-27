import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { MaximizeHandler } from './maximize.handler';

function setup() {
  const window = new RecordedMock();
  return { window, handler: new MaximizeHandler(new ControlService(window)) };
}

describe('MaximizeHandler (validation)', () => {
  test('[WNMAXH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const { window, handler } = setup();
    expect(await dispatch(handler, { force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(window.calls).toStrictEqual([]);
  });

  test('[WNMAXH-VAL-U02] refuses a missing input', async () => {
    const { window, handler } = setup();
    expect(await dispatch(handler, null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
    expect(window.calls).toStrictEqual([]);
  });

  test('[WNMAXH-VAL-U03] refuses an input that is not an object', async () => {
    const { window, handler } = setup();
    expect(await dispatch(handler, 'maximize')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received string',
      },
    });
    expect(window.calls).toStrictEqual([]);
  });
});
