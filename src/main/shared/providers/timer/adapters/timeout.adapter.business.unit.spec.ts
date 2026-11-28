import { describe, expect, test } from 'vitest';
import { TimeoutAdapter } from './timeout.adapter';

describe('TimeoutAdapter', () => {
  test('[TIMEOU-BUS-U01] the sleep ends with true after the time asked', async () => {
    expect(await new TimeoutAdapter().sleep(1)).toStrictEqual({ ok: true, value: true });
  });
});
