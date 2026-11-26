import { describe, expect, test } from 'vitest';
import { readEnv } from './env';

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
