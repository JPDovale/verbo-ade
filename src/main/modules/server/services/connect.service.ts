import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { hostContract } from '../../../../shared/contracts/host.contract';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';
import type { LauncherProvider } from '../../../shared/providers/launcher/launcher.provider';
import type { LinkProvider } from '../../../shared/providers/link/link.provider';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';

/** Uma resposta de `host:restart` que se entende (`{ restarting }`). */
function answered(value: unknown): value is { restarting: unknown } {
  return typeof value === 'object' && value !== null && 'restarting' in value;
}

/** O servidor aceitou reiniciar. */
function restarting(value: { restarting: unknown }): boolean {
  return value.restarting === true;
}

/** Quanto esperar para pedir o reinício de novo a um servidor ocupado (com turno rodando). */
const BUSY_RETRY_MS = 60 * 1000;
/** O tempo para o servidor que aceitou reiniciar sair (ele responde e sai logo depois). */
const LEAVE_MS = 1000;

/**
 * Conecta ao servidor desta máquina. Se ele não responde, é subido: pelo serviço do sistema
 * (instalado na primeira vez, para ele subir sozinho no boot) ou, sem serviço, solto.
 *
 * Depois de uma atualização, o servidor rodando pode ser mais velho que esta interface:
 * - Com outro código (o `build`), ele é reiniciado assim que nenhum turno estiver rodando: o pedido
 *   se repete até ele aceitar. Se ele volta com o mesmo código, o serviço do sistema aponta para
 *   outro executável (o AppImage mudou de lugar): o serviço é instalado de novo, com o deste app.
 * - Com outro protocolo, ele recusa a conexão e não atende nem o pedido de reinício: o serviço é
 *   instalado de novo na hora, e o servidor sobe com o código deste app (os turnos interrompidos
 *   são retomados por ele).
 */
export class ConnectService {
  constructor(
    private readonly link: LinkProvider,
    private readonly launcher: LauncherProvider,
    private readonly timer: TimerProvider,
  ) {}

  async execute(): Promise<Result<ServerInfo, AppError>> {
    const first = await this.link.connect();
    if (first.ok) return this.upgrade(first.value);
    if (first.error.code === 'protocol-mismatch') return this.replace(first);
    if (first.error.code !== 'server-offline') return first;
    const installed = await this.launcher.install();
    if (!installed.ok) this.launcher.start();
    const arrived = await this.arrival();
    return arrived.ok ? this.upgrade(arrived.value) : arrived;
  }

  /** Espera o servidor que está subindo: a conexão volta sozinha, e a chamada espera por ela. */
  private async arrival(): Promise<Result<ServerInfo, AppError>> {
    const status = await this.link.call(hostContract.status.channel, {});
    if (!status.ok) return status;
    const link = this.link.status();
    if (!link.ok) return link;
    return link.value.server
      ? ok(link.value.server)
      : fail({ code: 'server-offline', message: 'O servidor desta máquina não subiu.' });
  }

  /** Conecta de novo, esperando o servidor que ainda está subindo. */
  private async reach(): Promise<Result<ServerInfo, AppError>> {
    const linked = await this.link.connect();
    if (linked.ok || linked.error.code !== 'server-offline') return linked;
    return this.arrival();
  }

  /** O servidor fala outro protocolo: o serviço volta a ser o deste app, e ele sobe de novo. */
  private async replace(
    refused: Result<ServerInfo, AppError>,
  ): Promise<Result<ServerInfo, AppError>> {
    const installed = await this.launcher.install();
    return installed.ok ? this.reach() : refused;
  }

  private async upgrade(server: ServerInfo): Promise<Result<ServerInfo, AppError>> {
    const build = this.launcher.build();
    if (!build.ok || build.value === server.build) return ok(server);
    if (!(await this.restart())) return ok(server);
    await this.timer.sleep(LEAVE_MS);
    const back = await this.reach();
    if (!back.ok || back.value.build !== server.build) return back;
    const installed = await this.launcher.install();
    return installed.ok ? this.reach() : back;
  }

  /** Pede o reinício até o servidor aceitar; `false` quando o pedido falha (a conexão caiu). */
  private async restart(): Promise<boolean> {
    for (;;) {
      const restart = await this.link.call(hostContract.restart.channel, {});
      if (!restart.ok || !answered(restart.value)) return false;
      if (restarting(restart.value)) return true;
      await this.timer.sleep(BUSY_RETRY_MS);
    }
  }
}
