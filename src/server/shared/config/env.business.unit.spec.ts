import { describe, expect, test } from 'vitest';
import { inheritedEnv, readEnv } from './env';

describe('server env', () => {
  test('[ENV0-BUS-U01] reads the variables the server knows', () => {
    expect(
      readEnv({
        VERBO_PRIVATE_DIR: '/p',
        VERBO_CONFIG_DIR: '/c',
        XDG_CONFIG_HOME: '/x',
        APPDATA: '/a',
        APPIMAGE: '/app.AppImage',
        ELECTRON_RUN_AS_NODE: '1',
      }),
    ).toStrictEqual({
      VERBO_PRIVATE_DIR: '/p',
      VERBO_CONFIG_DIR: '/c',
      XDG_CONFIG_HOME: '/x',
      APPDATA: '/a',
      APPIMAGE: '/app.AppImage',
      ELECTRON_RUN_AS_NODE: '1',
    });
  });

  test('[ENV0-BUS-U02] leaves out the variables it does not know, and the ones not set', () => {
    expect(readEnv({ HOME: '/home/a', PATH: '/bin' })).toStrictEqual({});
  });

  test('[ENV0-BUS-U03] refuses an empty folder', () => {
    expect(() => readEnv({ VERBO_PRIVATE_DIR: '' })).toThrow(
      'Too small: expected string to have >=1 characters',
    );
  });

  test('[ENV0-BUS-U04] passes on every variable to the children, as it is', () => {
    expect(inheritedEnv({ HOME: '/home/a', SECRET: 'x', EMPTY: undefined })).toStrictEqual({
      HOME: '/home/a',
      SECRET: 'x',
      EMPTY: undefined,
    });
  });

  test('[ENV0-BUS-U05] is a copy of the source, not the source itself', () => {
    const source = { HOME: '/home/a' };
    expect(inheritedEnv(source)).not.toBe(source);
  });
});
