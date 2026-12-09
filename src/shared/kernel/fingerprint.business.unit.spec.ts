import { describe, expect, test } from 'vitest';
import { buildPrint, fingerprint } from './fingerprint';

describe('fingerprint', () => {
  test('[FINGER-BUS-U01] the same text always gives the same short hexadecimal summary', () => {
    expect(fingerprint('pnpm test')).toBe('a39ab3edadcc5');
    expect(fingerprint('pnpm test')).toBe('a39ab3edadcc5');
    expect(fingerprint('')).toBe('bdcb81aee8d83');
  });

  test('[FINGER-BUS-U02] any change, even of one character or of the order, gives another summary', () => {
    const summaries = ['pnpm test', 'pnpm tests', 'Pnpm test', 'test pnpm', '', ' '].map(
      fingerprint,
    );
    expect(new Set(summaries).size).toBe(summaries.length);
  });

  test('[FINGER-BUS-U03] a build print is the version and the summary of the code', () => {
    expect(buildPrint('1.2.3', '12345')).toBe('1.2.3-a72bbfd20c815');
    expect(buildPrint('1.2.4', '12345')).toBe('1.2.4-a72bbfd20c815');
    expect(buildPrint('1.2.3', '1234567890')).toBe('1.2.3-1d427df9e8cb76');
  });
});
