import { describe, expect, test } from 'vitest';
import { fingerprint } from './fingerprint';

describe('fingerprint', () => {
  test('[FINGER-BUS-U01] the same text always gives the same short hexadecimal summary', () => {
    const summary = fingerprint('pnpm test');
    expect(summary).toMatch(/^[0-9a-f]{1,14}$/);
    expect(fingerprint('pnpm test')).toBe(summary);
  });

  test('[FINGER-BUS-U02] any change, even of one character or of the order, gives another summary', () => {
    const summaries = ['pnpm test', 'pnpm tests', 'Pnpm test', 'test pnpm', '', ' '].map(
      fingerprint,
    );
    expect(new Set(summaries).size).toBe(summaries.length);
  });
});
