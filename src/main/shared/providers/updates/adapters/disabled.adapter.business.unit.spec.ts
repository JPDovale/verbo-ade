import { describe, expect, test } from 'vitest';
import { DisabledAdapter } from './disabled.adapter';

const STOPPED = {
  ok: true,
  value: { status: 'disabled', current: '0.0.3', version: null, progress: null, detail: null },
};

describe('DisabledAdapter', () => {
  test('[DISABL-BUS-U01] the update is stopped, with the version of the code, and checking finds nothing', async () => {
    const updates = new DisabledAdapter('0.0.3');
    expect(updates.state()).toStrictEqual(STOPPED);
    expect(await updates.check()).toStrictEqual(STOPPED);
    expect(updates.watch()).toStrictEqual({ ok: true, value: true });
  });

  test('[DISABL-BUS-U02] installing is refused as unavailable', () => {
    expect(new DisabledAdapter('0.0.3').install()).toStrictEqual({
      ok: false,
      error: {
        code: 'unavailable',
        message: 'A atualização do app está indisponível no modo web.',
      },
    });
  });
});
