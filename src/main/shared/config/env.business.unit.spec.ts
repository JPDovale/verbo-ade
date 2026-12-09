import { describe, expect, test } from 'vitest';
import { launchEnv, readEnv } from './env';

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

describe('readEnv (where the app runs from)', () => {
  test('[ENV-BUS-U06] reads the AppImage the app runs from and the data folder of the user', () => {
    expect(
      readEnv({ APPIMAGE: '/home/x/Apps/verbo-ade.AppImage', XDG_DATA_HOME: '/home/x/.dados' }),
    ).toStrictEqual({
      APPIMAGE: '/home/x/Apps/verbo-ade.AppImage',
      XDG_DATA_HOME: '/home/x/.dados',
    });
  });
});

describe('readEnv (an app of its own)', () => {
  test('[ENV-BUS-U07] reads the data folder that takes the place of the system one', () => {
    expect(readEnv({ VERBO_USER_DATA: '/tmp/verbo-sandbox-1/user-data' })).toStrictEqual({
      VERBO_USER_DATA: '/tmp/verbo-sandbox-1/user-data',
    });
  });

  test('[ENV-BUS-U08] refuses an empty data folder', () => {
    expect(() => readEnv({ VERBO_USER_DATA: '' })).toThrow('Too small');
  });
});

describe('launchEnv', () => {
  test('[ENV-BUS-U04] passes on every variable of the app, as it is, with the private folder', () => {
    expect(
      launchEnv('/home/x/.verbo-ade', {
        PATH: '/usr/bin',
        ANTHROPIC_API_KEY: 'sk-1',
        EMPTY: undefined,
      }),
    ).toStrictEqual({
      PATH: '/usr/bin',
      ANTHROPIC_API_KEY: 'sk-1',
      EMPTY: undefined,
      VERBO_PRIVATE_DIR: '/home/x/.verbo-ade',
    });
  });

  test('[ENV-BUS-U05] is a copy of the source, not the source itself', () => {
    const source = { HOME: '/home/x', VERBO_PRIVATE_DIR: '/old' };
    const copy = launchEnv('/home/x/.verbo-ade', source);
    expect(copy).not.toBe(source);
    expect(copy).toStrictEqual({ HOME: '/home/x', VERBO_PRIVATE_DIR: '/home/x/.verbo-ade' });
    expect(source).toStrictEqual({ HOME: '/home/x', VERBO_PRIVATE_DIR: '/old' });
  });
});
