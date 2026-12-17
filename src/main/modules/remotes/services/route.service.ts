import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import { LOCAL_MACHINE } from '../../../../shared/schemas/remote.schema';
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
 * máquina vão a ela; o resto, à máquina em foco (a do contexto escolhido).
 */
export class RouteService {
  constructor(private readonly fleet: FleetProvider) {}

  execute(channel: string, input: unknown): Promise<Result<unknown, AppError>> {
    return this.fleet.call(LOCAL_ONLY.has(channel) ? LOCAL_MACHINE : null, channel, input);
  }
}
