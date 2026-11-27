import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { OsServiceAdapter, type Host } from './os-service.adapter';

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
function machine(
  platform: NodeJS.Platform,
  failing: readonly string[] = [],
): { host: Host; calls: string[] } {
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
  return { host: { platform, home: tempFolder(), user: 'ana', uid: 501, run }, calls };
}

describe('OsServiceAdapter', () => {
  test('[OSSERV-BUS-U01] on Linux installs a systemd user unit, enables, restarts and lingers', () => {
    const { host, calls } = machine('linux');
    const file = join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service');
    expect(new OsServiceAdapter(host).install(command)).toStrictEqual({ ok: true, value: file });
    expect(readFileSync(file, 'utf8')).toBe(
      [
        '[Unit]',
        'Description=Verbo ADE server',
        'After=network-online.target',
        '',
        '[Service]',
        'ExecStart="/opt/Verbo ADE/verbo" "/opt/app/server.js" "serve"',
        'Environment="VERBO_SECRET=/home/ana/.verbo-ade"',
        'Environment="ELECTRON_RUN_AS_NODE=1"',
        'Restart=always',
        'RestartSec=2',
        '',
        '[Install]',
        'WantedBy=default.target',
        '',
      ].join('\n'),
    );
    expect(calls).toStrictEqual([
      'systemctl --user daemon-reload',
      'systemctl --user enable verbo-ade.service',
      'systemctl --user restart verbo-ade.service',
      'loginctl enable-linger ana',
    ]);
  });

  test('[OSSERV-BUS-U02] on Linux quotes and escapes the paths of the unit', () => {
    const { host } = machine('linux');
    new OsServiceAdapter(host).install({ exec: 'C:\\a "b"', args: [], env: {} });
    const unit = readFileSync(
      join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service'),
      'utf8',
    );
    expect(unit.split('\n')[5]).toBe('ExecStart="C:\\\\a \\"b\\""');
  });

  test('[OSSERV-BUS-U03] without linger the unit still installs and says it starts at login', () => {
    const { host } = machine('linux', ['loginctl enable-linger ana']);
    const file = join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service');
    expect(new OsServiceAdapter(host).install(command)).toStrictEqual({
      ok: true,
      value: `${file} (sobe no login: o linger não pôde ser ligado)`,
    });
  });

  test('[OSSERV-BUS-U04] a failing systemctl is service-failed', () => {
    const { host } = machine('linux', ['systemctl --user enable verbo-ade.service']);
    expect(new OsServiceAdapter(host).install(command)).toStrictEqual({
      ok: false,
      error: { code: 'service-failed', message: 'systemctl falhou' },
    });
  });

  test('[OSSERV-BUS-U05] on Linux it is installed while the unit file exists, and uninstalls it', () => {
    const { host, calls } = machine('linux');
    const services = new OsServiceAdapter(host);
    const file = join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service');
    expect(services.installed()).toStrictEqual({ ok: true, value: false });
    services.install(command);
    expect(services.installed()).toStrictEqual({ ok: true, value: true });
    calls.splice(0);
    expect(services.uninstall()).toStrictEqual({ ok: true, value: file });
    expect(existsSync(file)).toBe(false);
    expect(services.installed()).toStrictEqual({ ok: true, value: false });
    expect(calls).toStrictEqual([
      'systemctl --user disable --now verbo-ade.service',
      'systemctl --user daemon-reload',
    ]);
  });

  test('[OSSERV-BUS-U06] on macOS installs a LaunchAgent, booting out the old one first', () => {
    const { host, calls } = machine('darwin');
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    expect(
      new OsServiceAdapter(host).install({ exec: '/a&b', args: ['<x>'], env: { K: '"v"' } }),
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

  test('[OSSERV-BUS-U07] on macOS an agent not loaded yet does not stop the install', () => {
    const { host, calls } = machine('darwin', [
      'launchctl bootout gui/501/com.jpdovale.verbo.server',
    ]);
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    expect(new OsServiceAdapter(host).install(command)).toStrictEqual({ ok: true, value: file });
    expect(calls[1]).toBe(`launchctl bootstrap gui/501 ${file}`);
  });

  test('[OSSERV-BUS-U08] on macOS it is installed while the plist exists, and uninstalls it', () => {
    const { host, calls } = machine('darwin');
    const services = new OsServiceAdapter(host);
    const file = join(host.home, 'Library', 'LaunchAgents', 'com.jpdovale.verbo.server.plist');
    services.install(command);
    expect(services.installed()).toStrictEqual({ ok: true, value: true });
    calls.splice(0);
    expect(services.uninstall()).toStrictEqual({ ok: true, value: file });
    expect(services.installed()).toStrictEqual({ ok: true, value: false });
    expect(calls).toStrictEqual(['launchctl bootout gui/501/com.jpdovale.verbo.server']);
  });

  test('[OSSERV-BUS-U09] on Windows creates a logon task with the env and runs it', () => {
    const { host, calls } = machine('win32');
    expect(
      new OsServiceAdapter(host).install({
        exec: 'C:\\verbo.exe',
        args: ['serve'],
        env: { A: '1' },
      }),
    ).toStrictEqual({ ok: true, value: 'Verbo ADE Server' });
    expect(calls).toStrictEqual([
      'schtasks /Create /F /SC ONLOGON /TN Verbo ADE Server /TR cmd /c set "A=1" && "C:\\\\verbo.exe" "serve"',
      'schtasks /Run /TN Verbo ADE Server',
    ]);
  });

  test('[OSSERV-BUS-U10] on Windows it is installed when the task answers the query', () => {
    const present = machine('win32');
    const absent = machine('win32', ['schtasks /Query /TN Verbo ADE Server']);
    expect(new OsServiceAdapter(present.host).installed()).toStrictEqual({ ok: true, value: true });
    expect(new OsServiceAdapter(absent.host).installed()).toStrictEqual({ ok: true, value: false });
    expect(present.calls).toStrictEqual(['schtasks /Query /TN Verbo ADE Server']);
  });

  test('[OSSERV-BUS-U11] on Windows uninstall deletes the task, and a failure is service-failed', () => {
    const working = machine('win32');
    const failing = machine('win32', ['schtasks /Delete /F /TN Verbo ADE Server']);
    expect(new OsServiceAdapter(working.host).uninstall()).toStrictEqual({
      ok: true,
      value: 'Verbo ADE Server',
    });
    expect(working.calls).toStrictEqual(['schtasks /Delete /F /TN Verbo ADE Server']);
    expect(new OsServiceAdapter(failing.host).uninstall()).toStrictEqual({
      ok: false,
      error: { code: 'service-failed', message: 'schtasks falhou' },
    });
  });

  test('[OSSERV-BUS-U12] an unsupported system has no service and runs nothing', () => {
    const { host, calls } = machine('aix');
    expect(new OsServiceAdapter(host).install(command)).toStrictEqual({
      ok: false,
      error: { code: 'unsupported', message: 'Sem serviço do sistema para aix.' },
    });
    expect(calls).toStrictEqual([]);
  });
});
