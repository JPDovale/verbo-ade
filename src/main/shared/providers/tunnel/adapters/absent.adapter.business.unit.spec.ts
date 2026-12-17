import { describe, expect, test } from 'vitest';
import { AbsentAdapter } from './absent.adapter';

const UNAVAILABLE = {
  ok: false,
  error: {
    code: 'unavailable',
    message:
      'As máquinas remotas estão indisponíveis no modo web: o túnel de ssh só existe no app.',
  },
};

describe('AbsentAdapter', () => {
  test('[ABSE0-BUS-U01] testing an address and trusting a key are refused as unavailable', async () => {
    const tunnel = new AbsentAdapter();
    expect(await tunnel.probe()).toStrictEqual(UNAVAILABLE);
    expect(await tunnel.trust()).toStrictEqual(UNAVAILABLE);
  });

  test('[ABSE0-BUS-U02] no wire is ever opened: there is no diagnosis, and nothing to try again', () => {
    const tunnel = new AbsentAdapter();
    expect(tunnel.diagnosis()).toStrictEqual({ ok: true, value: null });
    expect(tunnel.backoff()).toStrictEqual({ ok: true, value: null });
    expect(tunnel.forget()).toStrictEqual({ ok: true, value: false });
    expect(tunnel.stop()).toStrictEqual({ ok: true, value: 0 });
  });
});
