import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { dispatch } from '../../../../../shared/kernel/dispatch';
import type { Handler } from '../../../../../shared/kernel/handler';
import { IpcProvider, type Relay, type Served } from '../ipc.provider';

/** A parte do `ipcMain` do Electron que o adapter usa. */
export interface IpcRegistrar {
  handle(channel: string, listener: (event: unknown, raw: unknown) => Promise<unknown>): void;
}

/** Um handler que leva a operação adiante (ao servidor), para passar pelo mesmo `dispatch`. */
function relayed(operation: Relay['operations'][number], relay: Relay): Handler {
  return { contract: operation, handle: (input) => relay.forward(operation.channel, input) };
}

/**
 * O IPC do Electron: cada canal responde com o `dispatch` do seu handler; os canais do servidor,
 * com o `dispatch` de um handler que repassa a chamada.
 */
export class ElectronAdapter extends IpcProvider {
  constructor(private readonly registrar: IpcRegistrar) {
    super();
  }

  override serve(local: readonly Handler[], relay?: Relay): Result<Served, AppError> {
    const forwarded = relay ? relay.operations.map((operation) => relayed(operation, relay)) : [];
    const handlers = [...local, ...forwarded];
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
