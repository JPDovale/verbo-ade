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
/**
 * O teto da espera pelo servidor que aceitou reiniciar sair: ele responde e sai logo depois, e o
 * sinal é a conexão cair. O teto só cobre um que não sai.
 */
const LEAVE_CAP_MS = 10 * 1000;
/**
 * Quantas vezes a chegada do servidor é esperada enquanto a conexão ainda tenta voltar (cada uma até
 * o `waitMs` dela, 15 s): cobre a janela do `revive` (perto de 20 s) e a subida do servidor.
 */
const ARRIVAL_TRIES = 3;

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

  /**
   * Espera o servidor que está subindo: a conexão volta sozinha, e a chamada espera por ela. Uma
   * subida lenta, que passa da espera da chamada com a conexão ainda tentando, é esperada de novo.
   */
  private async arrival(tries = ARRIVAL_TRIES): Promise<Result<ServerInfo, AppError>> {
    const status = await this.link.call(hostContract.status.channel, {});
    if (!status.ok)
      return tries > 1 && this.coming(status.error) ? this.arrival(tries - 1) : status;
    const link = this.link.status();
    if (!link.ok) return link;
    return link.value.server
      ? ok(link.value.server)
      : fail({ code: 'server-offline', message: 'O servidor desta máquina não subiu.' });
  }

  /** A chamada falhou só por não esperar o bastante: a conexão ainda tenta voltar. */
  private coming(error: AppError): boolean {
    if (error.code !== 'server-offline') return false;
    const link = this.link.status();
    return link.ok && link.value.state === 'connecting';
  }

  /**
   * O servidor que aceitou reiniciar sai (o sinal é a conexão cair, com um teto) e a conexão volta
   * sozinha com o que subiu no lugar. Sem `connect`, as chamadas da interface feitas enquanto isso
   * esperam por ela, em vez de falhar com a troca da conexão.
   */
  private async comeback(): Promise<Result<ServerInfo, AppError>> {
    await Promise.race([this.link.dropped(), this.timer.sleep(LEAVE_CAP_MS)]);
    return this.arrival();
  }

  /** Conecta de novo (a conexão recusada não tenta sozinha), esperando o servidor que ainda sobe. */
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
    const back = await this.comeback();
    if (!back.ok || back.value.build !== server.build) return back;
    const installed = await this.launcher.install();
    return installed.ok ? this.comeback() : back;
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
