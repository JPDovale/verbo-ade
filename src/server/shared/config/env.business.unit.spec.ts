import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { adoptShellEnv, inheritedEnv, isHeadless, readEnv, shellEnvArgs } from './env';

describe('server env', () => {
  test('[ENV0-BUS-U01] reads the variables the server knows', () => {
    expect(
      readEnv(
        {
          VERBO_PRIVATE_DIR: '/p',
          VERBO_CONFIG_DIR: '/c',
          XDG_CONFIG_HOME: '/x',
          APPDATA: '/a',
          APPIMAGE: '/app.AppImage',
          APPDIR: '/tmp/.mount_app',
          ELECTRON_RUN_AS_NODE: '1',
        },
        '/tmp/.mount_app/verbo-ade',
      ),
    ).toStrictEqual({
      VERBO_PRIVATE_DIR: '/p',
      VERBO_CONFIG_DIR: '/c',
      XDG_CONFIG_HOME: '/x',
      APPDATA: '/a',
      APPIMAGE: '/app.AppImage',
      APPDIR: '/tmp/.mount_app',
      ELECTRON_RUN_AS_NODE: '1',
    });
  });

  test('[ENV0-BUS-U10] an AppImage inherited by a server that does not run from it is left out', () => {
    const inherited = {
      APPIMAGE: '/app.AppImage',
      APPDIR: '/tmp/.mount_app',
      VERBO_CONFIG_DIR: '/c',
    };
    expect(readEnv(inherited, '/copia/node_modules/electron/dist/electron')).toStrictEqual({
      APPDIR: '/tmp/.mount_app',
      VERBO_CONFIG_DIR: '/c',
    });
    expect(readEnv({ APPIMAGE: '/app.AppImage' }, '/tmp/.mount_app/verbo-ade')).toStrictEqual({});
    expect(readEnv(inherited, '/tmp/.mount_app2/verbo-ade')).toStrictEqual({
      APPDIR: '/tmp/.mount_app',
      VERBO_CONFIG_DIR: '/c',
    });
  });

  test('[ENV0-BUS-U11] the executable and the mount are compared as paths, not as text: the way each is written does not count', () => {
    const own = { APPIMAGE: '/app.AppImage', APPDIR: '/tmp/.mount_app/' };
    expect(readEnv(own, '/tmp/.mount_app/verbo-ade')).toStrictEqual(own);
    expect(
      readEnv({ ...own, APPDIR: '/tmp//.mount_app' }, '/tmp/.mount_app/./verbo-ade'),
    ).toStrictEqual({ APPIMAGE: '/app.AppImage', APPDIR: '/tmp//.mount_app' });
    expect(readEnv(own, '/tmp/.mount_app/usr/../verbo-ade')).toStrictEqual(own);
    expect(readEnv(own, '/tmp/.mount_app/../copia/electron')).toStrictEqual({
      APPDIR: '/tmp/.mount_app/',
    });
    expect(
      readEnv({ ...own, APPDIR: 'tmp/.mount_app' }, '/tmp/.mount_app/verbo-ade'),
    ).toStrictEqual({ APPDIR: 'tmp/.mount_app' });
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

  test('[ENV0-BUS-U06] the shell PATH comes first, with what only the server had at the end', () => {
    const target: Record<string, string | undefined> = { PATH: '/usr/bin:/srv/bin' };
    const output = `banner\n${mark({ PATH: '/asdf/shims:/usr/bin' })}`;
    expect(adoptShellEnv(output, target)).toStrictEqual(['PATH']);
    expect(target.PATH).toBe('/asdf/shims:/usr/bin:/srv/bin');
  });

  test('[ENV0-BUS-U07] adds the variables the server lacks and keeps the ones it has', () => {
    const target: Record<string, string | undefined> = { HOME: '/home/a', VERBO_CONFIG_DIR: '/c' };
    const output = mark({
      HOME: '/other',
      ASDF_DIR: '/asdf',
      PWD: '/x',
      SHLVL: '2',
      _: '/bin/env',
    });
    expect(adoptShellEnv(output, target)).toStrictEqual(['ASDF_DIR']);
    expect(target).toStrictEqual({ HOME: '/home/a', VERBO_CONFIG_DIR: '/c', ASDF_DIR: '/asdf' });
  });

  test('[ENV0-BUS-U08] without an environment between the marks, nothing changes', () => {
    const target: Record<string, string | undefined> = { PATH: '/usr/bin' };
    expect(adoptShellEnv('zsh: command not found', target)).toStrictEqual([]);
    expect(adoptShellEnv(marked('not json'), target)).toStrictEqual([]);
    expect(target).toStrictEqual({ PATH: '/usr/bin' });
  });

  test('[ENV0-BUS-U09] a real shell prints the environment its files build', () => {
    const [flags = '', script = ''] = shellEnvArgs(process.execPath);
    const output = execFileSync('/bin/sh', ['-c', `export PATH="/from/rc:$PATH"; ${script}`], {
      encoding: 'utf8',
      env: { PATH: '/usr/bin:/bin', HOME: '/home/a' },
    });
    const target: Record<string, string | undefined> = { PATH: '/usr/bin:/bin', HOME: '/home/a' };
    expect(flags).toBe('-ilc');
    expect(adoptShellEnv(output, target)).toStrictEqual(['PATH']);
    expect(target.PATH).toBe('/from/rc:/usr/bin:/bin');
  });

  test('[ENV0-BUS-U12] the server is headless only with VERBO_HEADLESS=1', () => {
    expect(readEnv({ VERBO_HEADLESS: '1' })).toStrictEqual({ VERBO_HEADLESS: '1' });
    expect([
      isHeadless(readEnv({ VERBO_HEADLESS: '1' })),
      isHeadless(readEnv({ VERBO_HEADLESS: '0' })),
      isHeadless(readEnv({ VERBO_HEADLESS: 'true' })),
      isHeadless(readEnv({ VERBO_HEADLESS: '' })),
      isHeadless(readEnv({})),
    ]).toStrictEqual([true, false, false, false, false]);
  });
});

/** O que o shell imprime: o ambiente entre as marcas. */
function mark(env: Readonly<Record<string, string>>): string {
  return marked(JSON.stringify(env));
}

function marked(body: string): string {
  return `__VERBO_SHELL_ENV__${body}__VERBO_SHELL_ENV__`;
}
