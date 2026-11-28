import { describe, expect, test } from 'vitest';
import { SystemAdapter } from './system.adapter';

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('SystemAdapter', () => {
  test('[CLKSYS-BUS-U01] the time of now is an ISO 8601 instant in UTC', () => {
    const now = new SystemAdapter().now();
    expect(now.ok).toBe(true);
    expect(now.ok && ISO.test(now.value)).toBe(true);
  });

  test('[CLKSYS-BUS-U02] the token has two hex digits per byte', () => {
    const token = new SystemAdapter(3).token();
    expect(token.ok && /^[0-9a-f]{6}$/.test(token.value)).toBe(true);
  });

  test('[CLKSYS-BUS-U03] two tokens differ', () => {
    const clock = new SystemAdapter(8);
    expect(clock.token()).not.toStrictEqual(clock.token());
  });

  test('[CLKSYS-BUS-U04] the sleep ends with true after the time asked', async () => {
    expect(await new SystemAdapter().sleep(1)).toStrictEqual({ ok: true, value: true });
  });
});
