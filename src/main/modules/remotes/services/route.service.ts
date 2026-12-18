import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { LOCAL_MACHINE, SYNC_BLOCKING } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';

/**
 * As operações que são sempre do servidor desta máquina, qualquer que seja a em foco: a transcrição
 * (o microfone e o modelo de fala ficam aqui), a aparência e o compositor da interface, e a lista de
 * máquinas remotas.
 */
const LOCAL_ONLY: ReadonlySet<string> = new Set(
  [
    ...Object.values(transcriptionContract),
    settingsContract.appearance,
    settingsContract.theme,
    settingsContract.font,
    settingsContract.language,
    settingsContract.glass,
    settingsContract.backdrop,
    settingsContract.wallpaper,
    settingsContract.pickWallpaper,
    settingsContract.composer,
    settingsContract.remember,
    remotesContract.list,
    remotesContract.add,
    remotesContract.remove,
  ].map((operation) => operation.channel),
);

/**
 * Leva ao servidor certo uma operação que o processo principal não atende: as que são sempre desta
 * máquina vão a ela; o resto, à máquina em foco (a do contexto escolhido). Uma remota cuja versão
 * está mudando, ou não ficou a da interface (sincronizando, baixando ou com a sincronização falha),
 * não recebe trabalho: a chamada falha com `out-of-sync`. Esperando o reinício, ela segue recebendo:
 * o reinício só vem quando os turnos de lá acabam, e a pessoa precisa responder os que esperam por ela.
 */
export class RouteService {
  constructor(private readonly fleet: FleetProvider) {}

  execute(channel: string, input: unknown): Promise<Result<unknown, AppError>> {
    if (LOCAL_ONLY.has(channel)) return this.fleet.call(LOCAL_MACHINE, channel, input);
    const blocked = this.blocked();
    if (blocked !== null)
      return Promise.resolve(
        fail({
          code: 'out-of-sync',
          message: `O servidor da máquina ${blocked} não está na versão desta interface.`,
        }),
      );
    return this.fleet.call(null, channel, this.marked(channel, input));
  }

  /**
   * A entrada do login de uma conta, com `remote` quando a máquina em foco é outra: o navegador da
   * pessoa não alcança o `localhost` de lá, e o login volta por dispositivo. As outras, intactas.
   */
  private marked(channel: string, input: unknown): unknown {
    if (channel !== connectionsContract.login.channel) return input;
    const focused = this.fleet.focused();
    if (!focused.ok || focused.value === LOCAL_MACHINE) return input;
    return typeof input === 'object' && input !== null ? { ...input, remote: true } : input;
  }

  /** O nome da máquina em foco quando a sincronização dela a bloqueia; `null` quando ela recebe trabalho. */
  private blocked(): string | null {
    const focused = this.fleet.focused();
    const states = this.fleet.states();
    if (!focused.ok || !states.ok) return null;
    const machine = states.value.find((one) => one.id === focused.value);
    const sync = machine?.sync?.state ?? 'current';
    return machine !== undefined && SYNC_BLOCKING.has(sync) ? machine.name : null;
  }
}
