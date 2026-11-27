import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { MinimizeHandler } from './minimize.handler';

function setup() {
  const window = new RecordedMock();
  return { window, handler: new MinimizeHandler(new ControlService(window)) };
}

describe('MinimizeHandler (validation)', () => {
  test('[WNMINH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const { window, handler } = setup();
    expect(await dispatch(handler, { force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(window.calls).toStrictEqual([]);
  });

  test('[WNMINH-VAL-U02] refuses a missing input', async () => {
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

  test('[WNMINH-VAL-U03] refuses an input that is not an object', async () => {
    const { window, handler } = setup();
    expect(await dispatch(handler, 'minimize')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received string',
      },
    });
    expect(window.calls).toStrictEqual([]);
  });
});
