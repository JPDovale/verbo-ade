import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

/**
 * Troca o arquivo inteiro de uma vez: grava um temporário novo ao lado (`wx`), forçado ao disco, e
 * renomeia por cima. Quem lê vê o antigo ou o novo, nunca a metade.
 */
function replaceFile(file: string, text: string, mode?: number): void {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, text, {
      flag: 'wx',
      flush: true,
      ...(mode === undefined ? {} : { mode }),
    });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

const UNIT = 'verbo-ade.service';

/** A máquina: a pasta do usuário, o nome dele e como rodar um comando. */
export interface SystemdHost {
  readonly home: string;
  readonly user: string;
  /** Roda o programa e devolve a saída (lança quando ele falha). */
  readonly run?: (file: string, args: readonly string[]) => string;
}

function quoted(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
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

/** O serviço do Linux: uma unidade do `systemd --user`, ligada com o `systemctl`. */
export class LinuxSystemdAdapter extends ServicesProvider {
  private readonly run: (file: string, args: readonly string[]) => string;

  constructor(private readonly host: SystemdHost) {
    super();
    this.run = host.run ?? ((file, args) => execFileSync(file, args, { encoding: 'utf8' }));
  }

  private unitFile(): string {
    return join(this.host.home, '.config', 'systemd', 'user', UNIT);
  }

  override install(command: Command): Result<string, AppError> {
    return this.attempt(() => {
      const file = this.unitFile();
      mkdirSync(dirname(file), { recursive: true });
      replaceFile(file, systemdUnit(command));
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
    });
  }

  override uninstall(): Result<string, AppError> {
    return this.attempt(() => {
      this.run('systemctl', ['--user', 'disable', '--now', UNIT]);
      rmSync(this.unitFile(), { force: true });
      this.run('systemctl', ['--user', 'daemon-reload']);
      return this.unitFile();
    });
  }

  override installed(): Result<boolean, AppError> {
    return ok(existsSync(this.unitFile()));
  }

  /** O que a ação devolve, ou a falha dela como `service-failed`. */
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
}
