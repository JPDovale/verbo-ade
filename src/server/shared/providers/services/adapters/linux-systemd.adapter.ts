import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

const UNIT = 'verbo-ade.service';

/** Onde o arquivo é gravado: o caminho (relativo à pasta deles) e o texto, trocado inteiro de uma vez. */
interface TextFiles {
  writeText(path: string, text: string): Result<string, AppError>;
}

/** A máquina: a pasta do usuário, o nome dele e como rodar um comando. */
export interface SystemdHost {
  readonly home: string;
  readonly user: string;
  /** Os arquivos da pasta do usuário: a unidade é gravada por eles, trocada inteira de uma vez. */
  readonly files: TextFiles;
  /** Roda o programa até o fim e devolve a saída (lança quando ele falha); a montagem dá um com prazo. */
  readonly run: (file: string, args: readonly string[]) => string;
}

function quoted(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/**
 * A unidade do `systemd --user`: sobe no boot (com linger) e volta sempre que o servidor sai. Na parada
 * (`KillMode=mixed`), só o servidor recebe o SIGTERM: o processo que monta o AppImage fica até ele
 * sair (sem ele, o código mapeado some no meio do encerramento e o servidor cai com SIGBUS).
 */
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
    `RestartPreventExitStatus=${String(ServicesProvider.HELD_EXIT_CODE)}`,
    'KillMode=mixed',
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
    this.run = host.run;
  }

  private unitFile(): string {
    return join(this.host.home, '.config', 'systemd', 'user', UNIT);
  }

  override install(command: Command): Result<string, AppError> {
    const written = this.host.files.writeText(
      join('.config', 'systemd', 'user', UNIT),
      systemdUnit(command),
    );
    if (!written.ok) return fail({ code: 'service-failed', message: written.error.message });
    return this.attempt(() => {
      const file = this.unitFile();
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

  override refresh(command: Command): Result<boolean, AppError> {
    const unit = systemdUnit(command);
    const file = this.unitFile();
    const current = this.attempt(() => (existsSync(file) ? readFileSync(file, 'utf8') : unit));
    if (!current.ok) return current;
    const same = current.value === unit;
    if (same || !current.value.includes(`\nExecStart=${quoted(command.exec)}`)) return ok(false);
    const written = this.host.files.writeText(join('.config', 'systemd', 'user', UNIT), unit);
    if (!written.ok) return fail({ code: 'service-failed', message: written.error.message });
    const reloaded = this.attempt(() => this.run('systemctl', ['--user', 'daemon-reload']));
    return reloaded.ok ? ok(true) : reloaded;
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
