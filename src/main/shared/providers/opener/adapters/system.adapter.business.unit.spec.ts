import { describe, expect, test } from 'vitest';
import { SystemAdapter } from './system.adapter';

describe('SystemAdapter', () => {
  test('[SYSTEM-BUS-U01] hands the address to the system', async () => {
    const launched: string[] = [];
    const opener = new SystemAdapter((url) => {
      launched.push(url);
      return Promise.resolve();
    });
    expect(await opener.open('https://example.com/a?b=1')).toStrictEqual({ ok: true, value: true });
    expect(launched).toStrictEqual(['https://example.com/a?b=1']);
  });

  test('[SYSTEM-BUS-U02] a system that cannot open it is open-failed, with what it said', async () => {
    const refusing = new SystemAdapter(() => Promise.reject(new Error('sem navegador')));
    expect(await refusing.open('https://example.com/')).toStrictEqual({
      ok: false,
      error: { code: 'open-failed', message: 'sem navegador' },
    });
    const odd = new SystemAdapter(() => Promise.reject('quebrou'));
    expect(await odd.open('https://example.com/')).toStrictEqual({
      ok: false,
      error: { code: 'open-failed', message: 'quebrou' },
    });
  });
});
