import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { FsAdapter } from '../../documents/adapters/fs.adapter';
import { MacosLaunchdAdapter, type LaunchdHost } from './macos-launchd.adapter';

const roots: string[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-service-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

const command: Command = {
  exec: '/opt/Verbo ADE/verbo',
  args: ['/opt/app/server.js', 'serve'],
  env: { VERBO_SECRET: '/home/ana/.verbo-ade', ELECTRON_RUN_AS_NODE: '1' },
};

/** Uma máquina numa pasta temporária que anota cada comando e falha nos roteirizados. */
function machine(failing: readonly string[] = []): { host: LaunchdHost; calls: string[] } {
  const calls: string[] = [];
  const run = (file: string, args: readonly string[]): string => {
    const call = [file, ...args].join(' ');
    calls.push(call);
    failing
      .filter((item) => item === call)
      .forEach(() => {
        throw new Error(`${file} falhou`);
      });
    return '';
  };
  const home = tempFolder();
  return { host: { home, uid: 501, files: new FsAdapter(home), run }, calls };
}

describe('MacosLaunchdAdapter', () => {
  test('[MACOSL-BUS-U01] installs a LaunchAgent, booting out the old one first', () => {
    const { host, calls } = machine();
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    expect(
      new MacosLaunchdAdapter(host).install({ exec: '/a&b', args: ['<x>'], env: { K: '"v"' } }),
    ).toStrictEqual({ ok: true, value: file });
    expect(readFileSync(file, 'utf8')).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0">',
        '<dict>',
        '  <key>Label</key>',
        '  <string>com.jpdovale.verbo.server</string>',
        '  <key>ProgramArguments</key>',
        '  <array>',
        '    <string>/a&amp;b</string>',
        '    <string>&lt;x&gt;</string>',
        '  </array>',
        '  <key>EnvironmentVariables</key>',
        '  <dict>',
        '    <key>K</key>',
        '    <string>&quot;v&quot;</string>',
        '  </dict>',
        '  <key>RunAtLoad</key>',
        '  <true/>',
        '  <key>KeepAlive</key>',
        '  <true/>',
        '</dict>',
        '</plist>',
        '',
      ].join('\n'),
    );
    expect(calls).toStrictEqual([
      'launchctl bootout gui/501/com.jpdovale.verbo.server',
      `launchctl bootstrap gui/501 ${file}`,
    ]);
  });

  test('[MACOSL-BUS-U02] an agent not loaded yet does not stop the install', () => {
    const { host, calls } = machine(['launchctl bootout gui/501/com.jpdovale.verbo.server']);
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    expect(new MacosLaunchdAdapter(host).install(command)).toStrictEqual({ ok: true, value: file });
    expect(calls[1]).toBe(`launchctl bootstrap gui/501 ${file}`);
  });

  test('[MACOSL-BUS-U03] it is installed while the plist exists, and uninstalls it', () => {
    const { host, calls } = machine();
    const services = new MacosLaunchdAdapter(host);
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    services.install(command);
    expect(services.installed()).toStrictEqual({ ok: true, value: true });
    calls.splice(0);
    expect(services.uninstall()).toStrictEqual({ ok: true, value: file });
    expect(services.installed()).toStrictEqual({ ok: true, value: false });
    expect(calls).toStrictEqual(['launchctl bootout gui/501/com.jpdovale.verbo.server']);
  });

  test('[MACOSL-BUS-U04] a LaunchAgent of an older version, same executable, is rewritten for the next login', () => {
    const { host, calls } = machine();
    const services = new MacosLaunchdAdapter(host);
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    services.install(command);
    const fresh = readFileSync(file, 'utf8');
    writeFileSync(file, fresh.replace('serve', 'old'));
    calls.splice(0);
    expect(services.refresh(command)).toStrictEqual({ ok: true, value: true });
    expect(readFileSync(file, 'utf8')).toBe(fresh);
    expect(calls).toStrictEqual([]);
  });

  test('[MACOSL-BUS-U05] without an agent, with the same one or with one of another executable, nothing is rewritten', () => {
    const { host } = machine();
    const services = new MacosLaunchdAdapter(host);
    expect(services.refresh(command)).toStrictEqual({ ok: true, value: false });
    services.install(command);
    expect(services.refresh(command)).toStrictEqual({ ok: true, value: false });
    expect(services.refresh({ ...command, exec: '/dev/electron' })).toStrictEqual({
      ok: true,
      value: false,
    });
  });
});
