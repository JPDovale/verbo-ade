import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SpawnAdapter, type Launch } from './spawn.adapter';

const roots: string[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-launch-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Um app de mentira: o script do servidor (rodado pelo Node) e o package.json. */
function app(script: string, manifest = '{"version":"1.2.3"}', managed = true): Launch {
  const folder = tempFolder();
  writeFileSync(join(folder, 'server.js'), script);
  writeFileSync(join(folder, 'package.json'), manifest);
  return {
    execPath: process.execPath,
    script: join(folder, 'server.js'),
    packageFile: join(folder, 'package.json'),
    env: { VERBO_PRIVATE_DIR: folder },
    managed,
  };
}

function readRan(launch: Launch): string {
  return readFileSync(join(launch.env.VERBO_PRIVATE_DIR ?? '', 'ran.json'), 'utf8');
}

/** Escreve num arquivo o que recebeu (argumentos e ambiente) e sai com o código dado. */
const RECORDER = `
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
writeFileSync(join(process.env.VERBO_PRIVATE_DIR, 'ran.json'), JSON.stringify({
  args: process.argv.slice(2),
  node: process.env.ELECTRON_RUN_AS_NODE,
}));
`;

/** Grava o pid e roda até um SIGTERM, que ele anota antes de sair. */
const STOPPABLE = `
${RECORDER}
const folder = process.env.VERBO_PRIVATE_DIR;
process.on('SIGTERM', () => {
  writeFileSync(join(folder, 'stopped.txt'), 'SIGTERM');
  process.exit(0);
});
writeFileSync(join(folder, 'pid.txt'), String(process.pid));
setInterval(() => {}, 1000);
`;

function readStopped(launch: Launch): string {
  return readFileSync(join(launch.env.VERBO_PRIVATE_DIR ?? '', 'stopped.txt'), 'utf8');
}

function readPid(launch: Launch): string {
  return readFileSync(join(launch.env.VERBO_PRIVATE_DIR ?? '', 'pid.txt'), 'utf8');
}

describe('SpawnAdapter', () => {
  test('[SPAWN-BUS-U01] the build is the version and the summary of the code of the script', () => {
    const launch = app('// 12 bytes\n');
    expect(new SpawnAdapter(launch).build()).toStrictEqual({
      ok: true,
      value: '1.2.3-120786b3819533',
    });
  });

  test('[SPAWN-BUS-U02] a package.json without a version counts as 0.0.0', () => {
    expect(new SpawnAdapter(app('x', '{}')).build()).toStrictEqual({
      ok: true,
      value: '0.0.0-189af1820c6f5',
    });
    expect(new SpawnAdapter(app('x', 'null')).build()).toStrictEqual({
      ok: true,
      value: '0.0.0-189af1820c6f5',
    });
  });

  test('[SPAWN-BUS-U03] an unreadable app is build-unknown', () => {
    const launch = { ...app('x'), packageFile: join(tempFolder(), 'missing.json') };
    expect(new SpawnAdapter(launch).build()).toStrictEqual({
      ok: false,
      error: {
        code: 'build-unknown',
        message: `Error: ENOENT: no such file or directory, open '${launch.packageFile}'`,
      },
    });
  });

  test('[SPAWN-BUS-U04] install runs the script with install, as Node, and answers its output', async () => {
    const launch = app(`${RECORDER}\nconsole.log('instalado');\nconsole.error('aviso');\n`);
    expect(await new SpawnAdapter(launch).install()).toStrictEqual({
      ok: true,
      value: 'instalado\naviso',
    });
    expect(JSON.parse(readRan(launch))).toStrictEqual({ args: ['install'], node: '1' });
  });

  test('[SPAWN-BUS-U05] an install that exits with an error is install-failed, with the output', async () => {
    const launch = app("console.error('sem systemd');\nprocess.exit(3);\n");
    expect(await new SpawnAdapter(launch).install()).toStrictEqual({
      ok: false,
      error: { code: 'install-failed', message: 'sem systemd' },
    });
  });

  test('[SPAWN-BUS-U06] an executable that does not exist is install-failed', async () => {
    const launch = { ...app('x'), execPath: join(tempFolder(), 'no-electron') };
    expect(await new SpawnAdapter(launch).install()).toStrictEqual({
      ok: false,
      error: { code: 'install-failed', message: `spawn ${launch.execPath} ENOENT` },
    });
  });

  test('[SPAWN-BUS-U07] in development the service is not installed', async () => {
    const launch = app(RECORDER, '{"version":"1.0.0"}', false);
    expect(await new SpawnAdapter(launch).install()).toStrictEqual({
      ok: false,
      error: { code: 'unmanaged', message: 'Em desenvolvimento o serviço não é instalado.' },
    });
  });

  test('[SPAWN-BUS-U08] start lets the server loose with serve', () => {
    expect(new SpawnAdapter(app('')).start()).toStrictEqual({ ok: true, value: true });
  });

  test('[SPAWN-BUS-U10] from an AppImage the loose server runs through the AppImage, as Node', async () => {
    const launch = app('');
    const appImage = join(tempFolder(), 'Verbo.AppImage');
    writeFileSync(appImage, `#!${process.execPath}\n${RECORDER}`);
    chmodSync(appImage, 0o755);
    expect(new SpawnAdapter({ ...launch, appImage }).start()).toStrictEqual({
      ok: true,
      value: true,
    });
    await vi.waitFor(() =>
      expect(JSON.parse(readRan(launch))).toStrictEqual({
        args: [
          '-e',
          "const p=require('node:path');import(require('node:url').pathToFileURL(p.join(p.dirname(process.execPath),'resources','app.asar','out','main','server.js')).href)",
          '--',
          '--no-sandbox',
          'serve',
        ],
        node: '1',
      }),
    );
  });

  test('[SPAWN-BUS-U11] revive installs the service again, and no server is let loose', async () => {
    const launch = app(RECORDER);
    expect(await new SpawnAdapter(launch).revive()).toStrictEqual({ ok: true, value: 'service' });
    expect(JSON.parse(readRan(launch))).toStrictEqual({ args: ['install'], node: '1' });
  });

  test('[SPAWN-BUS-U12] without the service (in development) revive lets the server loose', async () => {
    const launch = app(RECORDER, '{"version":"1.0.0"}', false);
    expect(await new SpawnAdapter(launch).revive()).toStrictEqual({ ok: true, value: 'loose' });
    await vi.waitFor(() =>
      expect(JSON.parse(readRan(launch))).toStrictEqual({ args: ['serve'], node: '1' }),
    );
  });

  test('[SPAWN-BUS-U13] a revive whose install fails and that cannot spawn is start-failed', async () => {
    const launch = { ...app(''), execPath: 'no\0de', managed: false };
    expect(await new SpawnAdapter(launch).revive()).toStrictEqual({
      ok: false,
      error: {
        code: 'start-failed',
        message:
          "TypeError [ERR_INVALID_ARG_VALUE]: The argument 'file' must be a string without null bytes. Received 'no\\x00de'",
      },
    });
  });

  test('[SPAWN-BUS-U09] a launch that cannot be spawned is start-failed', () => {
    const launch = { ...app(''), execPath: 'no\0de' };
    expect(new SpawnAdapter(launch).start()).toStrictEqual({
      ok: false,
      error: {
        code: 'start-failed',
        message:
          "TypeError [ERR_INVALID_ARG_VALUE]: The argument 'file' must be a string without null bytes. Received 'no\\x00de'",
      },
    });
  });

  test('[SPAWN-BUS-U14] a tethered server is stopped by stop, with SIGTERM', async () => {
    const launch = { ...app(STOPPABLE), tethered: true };
    const launcher = new SpawnAdapter(launch);
    expect(launcher.start()).toStrictEqual({ ok: true, value: true });
    await vi.waitFor(() => readPid(launch));
    expect(JSON.parse(readRan(launch))).toStrictEqual({ args: ['serve'], node: '1' });
    expect(launcher.stop()).toStrictEqual({ ok: true, value: 1 });
    await vi.waitFor(() => expect(readStopped(launch)).toBe('SIGTERM'));
    await vi.waitFor(() => expect(launcher.stop()).toStrictEqual({ ok: true, value: 0 }));
  });

  test('[SPAWN-BUS-U15] a loose server is never stopped: it goes on after the interface', async () => {
    const launch = app(STOPPABLE);
    const launcher = new SpawnAdapter(launch);
    expect(launcher.start()).toStrictEqual({ ok: true, value: true });
    await vi.waitFor(() => readPid(launch));
    expect(launcher.stop()).toStrictEqual({ ok: true, value: 0 });
    expect(process.kill(Number(readPid(launch)), 'SIGTERM')).toBe(true);
    await vi.waitFor(() => expect(readStopped(launch)).toBe('SIGTERM'));
  });
});
