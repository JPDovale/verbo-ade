import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { appImageArgs } from '../../../../../shared/kernel/appimage';
import type { AppError } from '../../../../../shared/kernel/error';
import { buildPrint } from '../../../../../shared/kernel/fingerprint';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { LauncherProvider, type Revival } from '../launcher.provider';

/** Onde está o servidor que vem com o app e como rodá-lo. */
export interface Launch {
  /** O binário do Electron, que roda o servidor em modo Node. */
  readonly execPath: string;
  /** O script do servidor (`out/main/server.js`). */
  readonly script: string;
  /** O `package.json` do app, de onde sai a versão. */
  readonly packageFile: string;
  /** O ambiente do servidor (o do app, com a pasta privada). */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Pode instalar o serviço do sistema (fora do modo de desenvolvimento). */
  readonly managed: boolean;
  /**
   * O AppImage de onde o app roda. O servidor solto roda por ele, e não pelo binário montado: a
   * montagem do app some quando ele fecha, e o servidor continua.
   */
  readonly appImage?: string | undefined;
  /**
   * O servidor subido fica preso a este processo (o modo web): `stop` o para. Ele sobe destacado do
   * mesmo jeito, num grupo de processos só dele: o sinal que para este processo (o Ctrl+C, o SIGTERM
   * ao grupo) não chega a ele, e ele recebe um só pedido de parada, o do `stop`. Sem isso ele sobe
   * solto e continua depois que a interface fecha.
   */
  readonly tethered?: boolean;
}

/** O erro de um processo solto: ninguém espera por ele. */
function ignore(): void {
  // Nada a fazer.
}

/**
 * O servidor rodado pelo binário do próprio Electron com `ELECTRON_RUN_AS_NODE` (Node puro, sem
 * janela): `install` espera o comando acabar; `start` solta o processo, que não morre com o app.
 */
export class SpawnAdapter extends LauncherProvider {
  /** Os servidores subidos presos a este processo, que `stop` para. */
  private readonly tethered: ChildProcess[] = [];

  constructor(private readonly launch: Launch) {
    super();
  }

  private env(): Record<string, string | undefined> {
    return { ...this.launch.env, ELECTRON_RUN_AS_NODE: '1' };
  }

  override build(): Result<string, AppError> {
    try {
      const manifest: unknown = JSON.parse(readFileSync(this.launch.packageFile, 'utf8'));
      const version =
        typeof manifest === 'object' && manifest !== null && 'version' in manifest
          ? String(manifest.version)
          : '0.0.0';
      return ok(buildPrint(version, readFileSync(this.launch.script, 'utf8')));
    } catch (error) {
      return fail({ code: 'build-unknown', message: String(error) });
    }
  }

  override install(): Promise<Result<string, AppError>> {
    if (!this.launch.managed)
      return Promise.resolve(
        fail({ code: 'unmanaged', message: 'Em desenvolvimento o serviço não é instalado.' }),
      );
    return new Promise((resolve) => {
      const child = spawn(this.launch.execPath, [this.launch.script, 'install'], {
        env: this.env(),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const output: string[] = [];
      child.stdout.on('data', (chunk: Buffer) => output.push(chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => output.push(chunk.toString()));
      child.once('error', (error) =>
        resolve(fail({ code: 'install-failed', message: error.message })),
      );
      child.once('close', (code) =>
        resolve(
          code === 0
            ? ok(output.join('').trim())
            : fail({ code: 'install-failed', message: output.join('').trim() }),
        ),
      );
    });
  }

  override start(): Result<boolean, AppError> {
    try {
      const { appImage } = this.launch;
      const [exec, args] = appImage
        ? [appImage, appImageArgs('serve')]
        : [this.launch.execPath, [this.launch.script, 'serve']];
      const child = spawn(exec, args, {
        env: this.env(),
        detached: true,
        stdio: 'ignore',
      });
      // Um executável que falta falha depois: a conexão, que não volta, é quem mostra.
      child.once('error', ignore);
      child.unref();
      if (this.launch.tethered === true) this.tethered.push(child);
      return ok(true);
    } catch (error) {
      return fail({ code: 'start-failed', message: String(error) });
    }
  }

  override async revive(): Promise<Result<Revival, AppError>> {
    const installed = await this.install();
    if (installed.ok) return ok('service');
    const started = this.start();
    return started.ok ? ok('loose') : started;
  }

  override stop(): Result<number, AppError> {
    const running = this.tethered.filter(
      (child) => child.exitCode === null && child.signalCode === null,
    );
    running.forEach((child) => child.kill('SIGTERM'));
    return ok(running.length);
  }
}
