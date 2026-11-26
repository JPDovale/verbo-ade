import { describe, expect, test } from 'vitest';
import { inheritedEnv, readEnv } from './env';

describe('readEnv', () => {
  test('[ENV-BUS-U01] reads the renderer server of development', () => {
    expect(
      readEnv({ ELECTRON_RENDERER_URL: 'http://localhost:5173/', HOME: '/home/x' }),
    ).toStrictEqual({
      ELECTRON_RENDERER_URL: 'http://localhost:5173/',
    });
  });

  test('[ENV-BUS-U02] without the variable there is no renderer server', () => {
    expect(readEnv({})).toStrictEqual({});
  });

  test('[ENV-BUS-U03] refuses a renderer server that is not a URL', () => {
    expect(() => readEnv({ ELECTRON_RENDERER_URL: 'localhost' })).toThrow('Invalid URL');
  });
});

describe('inheritedEnv', () => {
  test('[ENV-BUS-U04] passes on every variable of the app, as it is', () => {
    expect(
      inheritedEnv({ PATH: '/usr/bin', ANTHROPIC_API_KEY: 'sk-1', EMPTY: undefined }),
    ).toStrictEqual({ PATH: '/usr/bin', ANTHROPIC_API_KEY: 'sk-1', EMPTY: undefined });
  });

  test('[ENV-BUS-U05] is a copy of the source, not the source itself', () => {
    const source = { HOME: '/home/x' };
    const copy = inheritedEnv(source);
    expect(copy).not.toBe(source);
    expect(copy).toStrictEqual({ HOME: '/home/x' });
  });
});
