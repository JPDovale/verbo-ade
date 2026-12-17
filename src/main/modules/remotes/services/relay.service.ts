import { browserEvents } from '../../../../shared/contracts/browser.contract';
import { hostEvents } from '../../../../shared/contracts/host.contract';
import { remotesEvents } from '../../../../shared/contracts/remotes.contract';
import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import { updatesEvents } from '../../../../shared/contracts/updates.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { LOCAL_MACHINE } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';
import type { IpcProvider } from '../../../shared/providers/ipc/ipc.provider';
import type { AlignService } from './align.service';
import type { SyncService } from './sync.service';

/** O que foi feito de um evento: passado às janelas, ou deixado de lado. */
export type Relayed = 'forwarded' | 'dropped';

/**
 * Os eventos da conexão com esta máquina que as janelas recebem mesmo com outra em foco: a
 * transcrição e a lista de máquinas, que são sempre daqui, e a volta da conexão local (depois de o
 * servidor daqui reiniciar, o que é sempre local relê; o resto relê à toa, sem dano).
 */
const ALWAYS: ReadonlySet<string> = new Set(
  [
    ...Object.values(transcriptionEvents),
    ...Object.values(remotesEvents),
    ...Object.values(hostEvents),
  ].map((event) => event.channel),
);

/**
 * Os canais em que o servidor de uma máquina remota nunca fala às janelas, nem em foco: os que são
 * só do servidor desta máquina (a transcrição, a lista de máquinas) e os do processo principal (as
 * atualizações do app, o navegador embutido). Dos de `host`, só o `host:upgrading` vem de um
 * servidor: a conexão deixa os outros de lado, e o `host:restored` que passa é o dela mesma.
 */
const NEVER_REMOTE: ReadonlySet<string> = new Set(
  [
    ...Object.values(transcriptionEvents),
    ...Object.values(remotesEvents),
    ...Object.values(updatesEvents),
    ...Object.values(browserEvents),
  ].map((event) => event.channel),
);

/** O que, vindo do servidor desta máquina, pede uma nova leitura da lista de máquinas remotas. */
const RESYNC: ReadonlySet<string> = new Set([
  hostEvents.restored.channel,
  remotesEvents.changed.channel,
]);

/**
 * O que, vindo do servidor de uma máquina remota, pede o alinhamento da versão dele com a da
 * interface: a conexão entrou (ou voltou), ou a sincronização de lá andou.
 */
const ALIGN: ReadonlySet<string> = new Set([
  hostEvents.restored.channel,
  hostEvents.upgrading.channel,
]);

/**
 * O que fazer com um evento que o servidor de uma máquina empurrou: os da máquina em foco vão às
 * janelas (menos, de uma remota, os canais que nunca são dela); os da local fora de foco, só os de
 * transcrição, os da lista de máquinas e a volta da conexão; o resto fica de lado (as janelas
 * mostram uma máquina por vez). Quando a conexão local entra, e quando a lista de máquinas muda
 * nela, as conexões são reconciliadas; quando a de uma remota entra, e a cada passo da
 * sincronização dela, a versão do servidor de lá é alinhada com a da interface.
 */
export class RelayService {
  constructor(
    private readonly fleet: FleetProvider,
    private readonly ipc: IpcProvider,
    private readonly sync: SyncService,
    private readonly align: AlignService,
  ) {}

  async execute(
    machine: string,
    channel: string,
    data: unknown,
  ): Promise<Result<Relayed, AppError>> {
    const relayed = this.relay(machine, channel, data);
    if (machine === LOCAL_MACHINE && RESYNC.has(channel)) await this.sync.execute();
    if (machine !== LOCAL_MACHINE && ALIGN.has(channel))
      await this.align.execute(
        channel === hostEvents.upgrading.channel
          ? { machine, cause: 'upgrading', data }
          : { machine, cause: 'restored' },
      );
    return relayed;
  }

  private relay(machine: string, channel: string, data: unknown): Result<Relayed, AppError> {
    const focused = this.fleet.focused();
    if (!focused.ok) return focused;
    const local = machine === LOCAL_MACHINE;
    if (!local && NEVER_REMOTE.has(channel)) return ok('dropped');
    if (machine !== focused.value && !(local && ALWAYS.has(channel))) return ok('dropped');
    const sent = this.ipc.forward(channel, data);
    return sent.ok ? ok('forwarded') : sent;
  }
}
