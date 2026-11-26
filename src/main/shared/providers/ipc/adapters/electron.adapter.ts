import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { dispatch } from '../../../ipc/dispatch';
import type { Handler } from '../../../ipc/handler';
import { IpcProvider, type Served } from '../ipc.provider';

/** A parte do `ipcMain` do Electron que o adapter usa. */
export interface IpcRegistrar {
  handle(channel: string, listener: (event: unknown, raw: unknown) => Promise<unknown>): void;
}

/** O IPC do Electron: cada canal responde com o `dispatch` do seu handler. */
export class ElectronAdapter extends IpcProvider {
  constructor(private readonly registrar: IpcRegistrar) {
    super();
  }

  override serve(handlers: readonly Handler[]): Result<Served, AppError> {
    const channels = handlers.map((handler) => handler.contract.channel);
    const repeated = channels.find((channel, index) => channels.indexOf(channel) !== index);
    if (repeated !== undefined)
      return fail({
        code: 'repeated-channel',
        message: `O canal ${repeated} tem mais de um handler.`,
      });
    handlers.forEach((handler) =>
      this.registrar.handle(handler.contract.channel, (_event, raw) => dispatch(handler, raw)),
    );
    return ok({ channels });
  }
}
