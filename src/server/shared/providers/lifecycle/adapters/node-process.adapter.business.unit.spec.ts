import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { NodeProcessAdapter, type Runtime } from './node-process.adapter';

const roots: string[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-lifecycle-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Um app numa pasta temporária: o `package.json` dado e um script de 5 bytes. */
function app(manifest: string): Runtime {
  const root = tempFolder();
  const script = join(root, 'server.js');
  const packageFile = join(root, 'package.json');
  writeFileSync(script, '12345');
  writeFileSync(packageFile, manifest);
  return {
    execPath: '/usr/bin/node',
    script,
    packageFile,
    electron: false,
    appImage: undefined,
    env: { VERBO_SECRET: '/s' },
  };
}

describe('NodeProcessAdapter', () => {
  test('[NODEPR-BUS-U01] the identity has the app version, a build print and the hostname', () => {
    const runtime = app('{"version":"1.2.3"}');
    expect(new NodeProcessAdapter(runtime).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
  });

  test('[NODEPR-BUS-U02] a package.json without a version counts as 0.0.0', () => {
    const runtime = app('{"name":"x"}');
    expect(new NodeProcessAdapter(runtime).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '0.0.0',
        build: '0.0.0-a72bbfd20c815',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
  });

  test('[NODEPR-BUS-U03] an unreadable package.json is identity-failed', () => {
    const runtime = app('not json');
    expect(new NodeProcessAdapter(runtime).identity()).toStrictEqual({
      ok: false,
      error: {
        code: 'identity-failed',
        message: 'SyntaxError: Unexpected token \'o\', "not json" is not valid JSON',
      },
    });
    expect(
      new NodeProcessAdapter({ ...runtime, packageFile: '/nope/x.json' }).identity(),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'identity-failed',
        message: "Error: ENOENT: no such file or directory, open '/nope/x.json'",
      },
    });
  });

  test('[NODEPR-BUS-U04] the command runs the script with serve and the given env', () => {
    const runtime = app('{}');
    expect(new NodeProcessAdapter(runtime).command()).toStrictEqual({
      ok: true,
      value: {
        exec: '/usr/bin/node',
        args: [runtime.script, 'serve'],
        env: { VERBO_SECRET: '/s' },
      },
    });
  });

  test('[NODEPR-BUS-U05] in the Electron binary the command runs it as Node', () => {
    const runtime = { ...app('{}'), electron: true };
    expect(new NodeProcessAdapter(runtime).command()).toStrictEqual({
      ok: true,
      value: {
        exec: '/usr/bin/node',
        args: [runtime.script, 'serve'],
        env: { VERBO_SECRET: '/s', ELECTRON_RUN_AS_NODE: '1' },
      },
    });
  });

  test('[NODEPR-BUS-U06] inside an AppImage the command boots the mounted script from the AppImage', () => {
    const runtime = { ...app('{}'), electron: true, appImage: '/apps/Verbo.AppImage' };
    expect(new NodeProcessAdapter(runtime).command()).toStrictEqual({
      ok: true,
      value: {
        exec: '/apps/Verbo.AppImage',
        args: [
          '-e',
          "const p=require('node:path');import(require('node:url').pathToFileURL(p.join(p.dirname(process.execPath),'resources','app.asar','out','main','server.js')).href)",
          '--',
          '--no-sandbox',
          'serve',
        ],
        env: { VERBO_SECRET: '/s', ELECTRON_RUN_AS_NODE: '1' },
      },
    });
  });

  test('[NODEPR-BUS-U07] restart answers at once and then exits with the restart code', async () => {
    const codes: number[] = [];
    const exited = new Promise<void>((resolve) => {
      const adapter = new NodeProcessAdapter(app('{}'), (code) => {
        codes.push(code);
        resolve();
      });
      expect(adapter.restart()).toStrictEqual({ ok: true, value: true });
      expect(codes).toStrictEqual([]);
    });
    await exited;
    expect(codes).toStrictEqual([75]);
  });

  test('[NODEPR-BUS-U08] keeps the identity it started with even when the code on disk changes', () => {
    const runtime = app('{"version":"1.2.3"}');
    const adapter = new NodeProcessAdapter(runtime);
    const first = adapter.identity();
    writeFileSync(runtime.script, '1234567890');
    writeFileSync(runtime.packageFile, '{"version":"9.9.9"}');
    expect(adapter.identity()).toStrictEqual(first);
    expect(adapter.identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
    expect(new NodeProcessAdapter(runtime).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '9.9.9',
        build: '9.9.9-1d427df9e8cb76',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
  });

  test('[NODEPR-BUS-U09] a failed identity is not kept: it is read again on the next call', () => {
    const runtime = app('not json');
    const adapter = new NodeProcessAdapter(runtime);
    expect(adapter.identity().ok).toBe(false);
    writeFileSync(runtime.packageFile, '{"version":"2.0.0"}');
    expect(adapter.identity()).toStrictEqual({
      ok: true,
      value: {
        version: '2.0.0',
        build: '2.0.0-a72bbfd20c815',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
  });

  test('[NODEPR-BUS-U10] a headless server comes back headless: the plain Node, the script and the variable in the env', () => {
    const runtime = { ...app('{}'), execPath: '/opt/verbo-ade-server/bin/node', headless: true };
    expect(new NodeProcessAdapter(runtime).command()).toStrictEqual({
      ok: true,
      value: {
        exec: '/opt/verbo-ade-server/bin/node',
        args: [runtime.script, 'serve'],
        env: { VERBO_SECRET: '/s', VERBO_HEADLESS: '1' },
      },
    });
  });

  test('[NODEPR-BUS-U12] a headless server of the installed package comes back through current: its Node, its script and the variable that points to it', () => {
    const runtime = {
      ...app('{}'),
      execPath: '/home/ana/.local/share/verbo-ade-server/1.2.3/bin/node',
      headless: true,
      home: '/home/ana/.local/share/verbo-ade-server/current',
    };
    expect(new NodeProcessAdapter(runtime).command()).toStrictEqual({
      ok: true,
      value: {
        exec: '/home/ana/.local/share/verbo-ade-server/current/bin/node',
        args: ['/home/ana/.local/share/verbo-ade-server/current/out/main/server.js', 'serve'],
        env: {
          VERBO_SECRET: '/s',
          VERBO_HEADLESS: '1',
          VERBO_SERVER_HOME: '/home/ana/.local/share/verbo-ade-server/current',
        },
      },
    });
  });

  test('[NODEPR-BUS-U13] without the variable, or out of the headless server, the command and the identity are as before', () => {
    const runtime = app('{"version":"1.2.3"}');
    const home = '/home/ana/.local/share/verbo-ade-server/current';
    expect(new NodeProcessAdapter({ ...runtime, home }).command()).toStrictEqual({
      ok: true,
      value: {
        exec: '/usr/bin/node',
        args: [runtime.script, 'serve'],
        env: { VERBO_SECRET: '/s' },
      },
    });
    expect(new NodeProcessAdapter({ ...runtime, home }).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
    expect(
      new NodeProcessAdapter({ ...runtime, headless: true, home: undefined }).command(),
    ).toStrictEqual({
      ok: true,
      value: {
        exec: '/usr/bin/node',
        args: [runtime.script, 'serve'],
        env: { VERBO_SECRET: '/s', VERBO_HEADLESS: '1' },
      },
    });
  });

  test('[NODEPR-BUS-U14] the identity says where the releases of the package are and the folder of its versions; a package.json without releases says none', () => {
    const runtime = app(
      '{"version":"1.2.3","releases":"https://github.com/dono/verbo-ade/releases/download"}',
    );
    const home = '/home/ana/.local/share/verbo-ade-server/current';
    expect(new NodeProcessAdapter({ ...runtime, headless: true, home }).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815-headless',
        hostname: hostname(),
        releases: 'https://github.com/dono/verbo-ade/releases/download',
        root: '/home/ana/.local/share/verbo-ade-server',
      },
    });
    const empty = app('{"version":"1.2.3","releases":""}');
    expect(new NodeProcessAdapter({ ...empty, headless: true }).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815-headless',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
  });

  test('[NODEPR-BUS-U11] a headless server has another build print than the server of the app, of the same code', () => {
    const runtime = app('{"version":"1.2.3"}');
    expect(new NodeProcessAdapter({ ...runtime, headless: true }).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815-headless',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
    expect(new NodeProcessAdapter({ ...runtime, headless: false }).identity()).toStrictEqual({
      ok: true,
      value: {
        version: '1.2.3',
        build: '1.2.3-a72bbfd20c815',
        hostname: hostname(),
        releases: null,
        root: null,
      },
    });
  });
});
