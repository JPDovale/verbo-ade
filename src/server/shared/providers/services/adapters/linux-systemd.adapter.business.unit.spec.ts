import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { FsAdapter } from '../../documents/adapters/fs.adapter';
import { LinuxSystemdAdapter, type SystemdHost } from './linux-systemd.adapter';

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
function machine(failing: readonly string[] = []): { host: SystemdHost; calls: string[] } {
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
  return { host: { home, user: 'ana', files: new FsAdapter(home), run }, calls };
}

describe('LinuxSystemdAdapter', () => {
  test('[LINUXS-BUS-U01] installs a systemd user unit, enables, restarts and lingers', () => {
    const { host, calls } = machine();
    const file = join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service');
    expect(new LinuxSystemdAdapter(host).install(command)).toStrictEqual({ ok: true, value: file });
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
        'RestartPreventExitStatus=73',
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

  test('[LINUXS-BUS-U02] quotes and escapes the paths of the unit', () => {
    const { host } = machine();
    new LinuxSystemdAdapter(host).install({ exec: 'C:\\a "b"', args: [], env: {} });
    const unit = readFileSync(
      join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service'),
      'utf8',
    );
    expect(unit.split('\n')[5]).toBe('ExecStart="C:\\\\a \\"b\\""');
  });

  test('[LINUXS-BUS-U03] without linger the unit still installs and says it starts at login', () => {
    const { host } = machine(['loginctl enable-linger ana']);
    const file = join(host.home, '.config', 'systemd', 'user', 'verbo-ade.service');
    expect(new LinuxSystemdAdapter(host).install(command)).toStrictEqual({
      ok: true,
      value: `${file} (sobe no login: o linger não pôde ser ligado)`,
    });
  });

  test('[LINUXS-BUS-U04] a failing systemctl is service-failed', () => {
    const { host } = machine(['systemctl --user enable verbo-ade.service']);
    expect(new LinuxSystemdAdapter(host).install(command)).toStrictEqual({
      ok: false,
      error: { code: 'service-failed', message: 'systemctl falhou' },
    });
  });

  test('[LINUXS-BUS-U05] it is installed while the unit file exists, and uninstalls it', () => {
    const { host, calls } = machine();
    const services = new LinuxSystemdAdapter(host);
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
});
