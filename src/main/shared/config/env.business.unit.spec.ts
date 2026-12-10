import { describe, expect, test } from 'vitest';
import { launchEnv, readEnv, readWebEnv } from './env';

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

describe('readWebEnv', () => {
  const sandbox = {
    WEB_PORT: '41234',
    VERBO_USER_DATA: '/tmp/sbx/user-data/',
    VERBO_CONFIG_DIR: '/tmp/sbx/config',
  };

  test('[ENV-BUS-U09] reads the port and the folders of the web mode, without the trailing slash', () => {
    expect(readWebEnv('/home/x', sandbox)).toStrictEqual({
      ok: true,
      value: { port: 41234, userData: '/tmp/sbx/user-data', config: '/tmp/sbx/config' },
    });
  });

  test('[ENV-BUS-U10] without any of the variables it does not start, and says which are missing', () => {
    expect(readWebEnv('/home/x', { WEB_PORT: '41234', VERBO_CONFIG_DIR: '' })).toStrictEqual({
      ok: false,
      error: {
        code: 'web-env',
        message:
          'Modo web (pnpm dev:web): faltam VERBO_USER_DATA, VERBO_CONFIG_DIR no ambiente. Ele exige WEB_PORT, VERBO_USER_DATA, VERBO_CONFIG_DIR: a porta da página e as pastas só dele, para nunca usar as do Verbo instalado.',
      },
    });
  });

  test('[ENV-BUS-U11] refuses a port that is not a port', () => {
    expect(readWebEnv('/home/x', { ...sandbox, WEB_PORT: '70000' })).toStrictEqual({
      ok: false,
      error: {
        code: 'web-env',
        message: 'Modo web (pnpm dev:web): WEB_PORT não é uma porta (de 1 a 65535): 70000.',
      },
    });
    expect(readWebEnv('/home/x', { ...sandbox, WEB_PORT: '80a' }).ok).toBe(false);
  });

  test('[ENV-BUS-U12] refuses relative folders', () => {
    expect(readWebEnv('/home/x', { ...sandbox, VERBO_CONFIG_DIR: 'config' })).toStrictEqual({
      ok: false,
      error: {
        code: 'web-env',
        message:
          'Modo web (pnpm dev:web): VERBO_USER_DATA e VERBO_CONFIG_DIR precisam ser caminhos absolutos.',
      },
    });
  });

  test('[ENV-BUS-U13] never takes the folders of the installed Verbo', () => {
    expect(
      readWebEnv('/home/x', { ...sandbox, VERBO_CONFIG_DIR: '/home/x/.verbo-ade/' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'web-env',
        message:
          'Modo web (pnpm dev:web): /home/x/.verbo-ade é do Verbo instalado: use pastas só do modo web (as de um sandbox).',
      },
    });
    expect(
      readWebEnv('/home/x', { ...sandbox, VERBO_USER_DATA: '/home/x/.config/Verbo ADE' }).ok,
    ).toBe(false);
    expect(
      readWebEnv('/home/x', {
        ...sandbox,
        XDG_CONFIG_HOME: '/home/x/.conf',
        VERBO_USER_DATA: '/home/x/.conf/Verbo ADE',
      }).ok,
    ).toBe(false);
  });
});
