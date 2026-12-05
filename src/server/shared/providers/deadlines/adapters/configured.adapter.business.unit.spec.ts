import { describe, expect, test } from 'vitest';
import { ConfiguredAdapter } from './configured.adapter';

describe('ConfiguredAdapter', () => {
  test('[CONFIG-BUS-U01] the limits are the ones the assembly read', () => {
    expect(
      new ConfiguredAdapter({ turn: 3_600_000, unattendedAsk: 60_000 }).limits(),
    ).toStrictEqual({
      ok: true,
      value: { turn: 3_600_000, unattendedAsk: 60_000 },
    });
  });
});
