import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

const UNIT = 'verbo-ade.service';
const AGENT = 'com.jpdovale.verbo.server';
const TASK = 'Verbo ADE Server';

/** A máquina: o sistema, a pasta do usuário, o nome dele e como rodar um comando. */
export interface Host {
  readonly platform: NodeJS.Platform;
  readonly home: string;
  readonly user: string;
  readonly uid: number;
  /** Roda o programa e devolve a saída (lança quando ele falha). */
  readonly run?: (file: string, args: readonly string[]) => string;
}

function quoted(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** A unidade do `systemd --user`: sobe no boot (com linger) e volta sempre que o servidor sai. */
function systemdUnit(command: Command): string {
  const env = Object.entries(command.env).map(
    ([key, value]) => `Environment=${quoted(`${key}=${value}`)}`,
  );
  return [
    '[Unit]',
    'Description=Verbo ADE server',
    'After=network-online.target',
    '',
    '[Service]',
    `ExecStart=${[command.exec, ...command.args].map(quoted).join(' ')}`,
    ...env,
    'Restart=always',
    'RestartSec=2',
    '',
    '[Install]',
    'WantedBy=default.target',
    '',
  ].join('\n');
}

/** O LaunchAgent do macOS: sobe no login e volta sempre que o servidor sai. */
function launchAgent(command: Command): string {
  const args = [command.exec, ...command.args].map(
    (arg) => `    <string>${escapeXml(arg)}</string>`,
  );
  const env = Object.entries(command.env).map(
    ([key, value]) => `    <key>${escapeXml(key)}</key>\n    <string>${escapeXml(value)}</string>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key>\n  <string>${AGENT}</string>`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    ...args,
    '  </array>',
    '  <key>EnvironmentVariables</key>',
    '  <dict>',
    ...env,
    '  </dict>',
    '  <key>RunAtLoad</key>\n  <true/>',
    '  <key>KeepAlive</key>\n  <true/>',
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

/** O serviço de cada sistema, instalado com as ferramentas dele (`systemctl`, `launchctl`, `schtasks`). */
export class OsServiceAdapter extends ServicesProvider {
  private readonly run: (file: string, args: readonly string[]) => string;

  constructor(private readonly host: Host) {
    super();
    this.run = host.run ?? ((file, args) => execFileSync(file, args, { encoding: 'utf8' }));
  }

  private unitFile(): string {
    return join(this.host.home, '.config', 'systemd', 'user', UNIT);
  }

  private agentFile(): string {
    return join(this.host.home, 'Library', 'LaunchAgents', `${AGENT}.plist`);
  }

  private write(file: string, text: string): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }

  private attempt(action: () => string): Result<string, AppError> {
    try {
      return ok(action());
    } catch (error) {
      return fail({
        code: 'service-failed',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  override install(command: Command): Result<string, AppError> {
    const platform = this.host.platform;
    if (platform === 'linux') return this.attempt(() => this.installSystemd(command));
    if (platform === 'darwin') return this.attempt(() => this.installLaunchd(command));
    if (platform === 'win32') return this.attempt(() => this.installTask(command));
    return this.unsupported();
  }

  private installSystemd(command: Command): string {
    const file = this.unitFile();
    this.write(file, systemdUnit(command));
    this.run('systemctl', ['--user', 'daemon-reload']);
    this.run('systemctl', ['--user', 'enable', UNIT]);
    this.run('systemctl', ['--user', 'restart', UNIT]);
    // Com linger o servidor sobe no boot, antes do login; sem permissão para ligá-lo, sobe no login.
    try {
      this.run('loginctl', ['enable-linger', this.host.user]);
    } catch {
      return `${file} (sobe no login: o linger não pôde ser ligado)`;
    }
    return file;
  }

  private installLaunchd(command: Command): string {
    const file = this.agentFile();
    const domain = `gui/${String(this.host.uid)}`;
    this.write(file, launchAgent(command));
    try {
      this.run('launchctl', ['bootout', `${domain}/${AGENT}`]);
    } catch {
      // Ainda não estava carregado.
    }
    this.run('launchctl', ['bootstrap', domain, file]);
    return file;
  }

  private installTask(command: Command): string {
    const env = Object.entries(command.env).map(([key, value]) => `set "${key}=${value}" &&`);
    const line = [...env, ...[command.exec, ...command.args].map(quoted)].join(' ');
    this.run('schtasks', ['/Create', '/F', '/SC', 'ONLOGON', '/TN', TASK, '/TR', `cmd /c ${line}`]);
    this.run('schtasks', ['/Run', '/TN', TASK]);
    return TASK;
  }

  private unsupported(): Result<never, AppError> {
    return fail({
      code: 'unsupported',
      message: `Sem serviço do sistema para ${this.host.platform}.`,
    });
  }

  override uninstall(): Result<string, AppError> {
    const platform = this.host.platform;
    if (!['linux', 'darwin', 'win32'].includes(platform)) return this.unsupported();
    return this.attempt(() => {
      if (platform === 'linux') {
        this.run('systemctl', ['--user', 'disable', '--now', UNIT]);
        rmSync(this.unitFile(), { force: true });
        this.run('systemctl', ['--user', 'daemon-reload']);
        return this.unitFile();
      }
      if (platform === 'darwin') {
        this.run('launchctl', ['bootout', `gui/${String(this.host.uid)}/${AGENT}`]);
        rmSync(this.agentFile(), { force: true });
        return this.agentFile();
      }
      this.run('schtasks', ['/Delete', '/F', '/TN', TASK]);
      return TASK;
    });
  }

  override installed(): Result<boolean, AppError> {
    const platform = this.host.platform;
    if (platform === 'linux') return ok(existsSync(this.unitFile()));
    if (platform === 'darwin') return ok(existsSync(this.agentFile()));
    if (platform !== 'win32') return this.unsupported();
    return this.attempt(() => this.run('schtasks', ['/Query', '/TN', TASK])).ok
      ? ok(true)
      : ok(false);
  }
}
