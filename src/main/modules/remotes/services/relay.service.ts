import { hostEvents } from '../../../../shared/contracts/host.contract';
import { remotesEvents } from '../../../../shared/contracts/remotes.contract';
import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { LOCAL_MACHINE } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';
import type { IpcProvider } from '../../../shared/providers/ipc/ipc.provider';
import type { SyncService } from './sync.service';

/** O que foi feito de um evento: passado às janelas, ou deixado de lado. */
export type Relayed = 'forwarded' | 'dropped';

/** Os eventos do servidor desta máquina que as janelas recebem mesmo com outra em foco. */
const ALWAYS: ReadonlySet<string> = new Set(
  [...Object.values(transcriptionEvents), ...Object.values(remotesEvents)].map(
    (event) => event.channel,
  ),
);

/** O que, vindo do servidor desta máquina, pede uma nova leitura da lista de máquinas remotas. */
const RESYNC: ReadonlySet<string> = new Set([
  hostEvents.restored.channel,
  remotesEvents.changed.channel,
]);

/**
 * O que fazer com um evento que o servidor de uma máquina empurrou: os da máquina em foco vão todos
 * às janelas; os da local fora de foco, só os de transcrição e os da lista de máquinas; o resto fica
 * de lado (as janelas mostram uma máquina por vez). Quando a conexão local entra, e quando a lista
 * de máquinas muda nela, as conexões são reconciliadas.
 */
export class RelayService {
  constructor(
    private readonly fleet: FleetProvider,
    private readonly ipc: IpcProvider,
    private readonly sync: SyncService,
  ) {}

  async execute(
    machine: string,
    channel: string,
    data: unknown,
  ): Promise<Result<Relayed, AppError>> {
    const relayed = this.relay(machine, channel, data);
    if (machine === LOCAL_MACHINE && RESYNC.has(channel)) await this.sync.execute();
    return relayed;
  }

  private relay(machine: string, channel: string, data: unknown): Result<Relayed, AppError> {
    const focused = this.fleet.focused();
    if (!focused.ok) return focused;
    const shared = machine === LOCAL_MACHINE && ALWAYS.has(channel);
    if (machine !== focused.value && !shared) return ok('dropped');
    const sent = this.ipc.forward(channel, data);
    return sent.ok ? ok('forwarded') : sent;
  }
}
