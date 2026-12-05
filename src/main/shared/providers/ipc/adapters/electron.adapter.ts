import { EVENT_CHANNEL } from '../../../../../shared/kernel/bridge';
import type { AppError } from '../../../../../shared/kernel/error';
import type { DataOf, Event } from '../../../../../shared/kernel/events';
import { describeIssues } from '../../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { dispatch } from '../../../../../shared/kernel/dispatch';
import type { Handler } from '../../../../../shared/kernel/handler';
import { IpcProvider, type Relay, type Served } from '../ipc.provider';

/** A parte do `ipcMain` do Electron que o adapter usa. */
export interface IpcRegistrar {
  handle(channel: string, listener: (event: unknown, raw: unknown) => Promise<unknown>): void;
}

/** As janelas abertas agora, a quem os eventos vão (o `webContents` de cada uma). */
export type Windows = () => readonly { send(channel: string, payload: unknown): void }[];

/** Um handler que leva a operação adiante (ao servidor), para passar pelo mesmo `dispatch`. */
function relayed(operation: Relay['operations'][number], relay: Relay): Handler {
  return { contract: operation, handle: (input) => relay.forward(operation.channel, input) };
}

/**
 * O IPC do Electron: cada canal responde com o `dispatch` do seu handler; os canais do servidor,
 * com o `dispatch` de um handler que repassa a chamada (lendo a saída com tolerância: o servidor pode
 * ser mais novo). Os eventos vão a todas as janelas pelo canal dos eventos.
 */
export class ElectronAdapter extends IpcProvider {
  constructor(
    private readonly registrar: IpcRegistrar,
    private readonly windows: Windows = () => [],
  ) {
    super();
  }

  override publish<E extends Event>(event: E, data: DataOf<E>): Result<number, AppError> {
    const parsed = event.data.safeParse(data);
    if (!parsed.success)
      return fail({
        code: 'invalid-event',
        message: `${event.channel}: ${describeIssues(parsed.error)}`,
      });
    return this.forward(event.channel, parsed.data);
  }

  override forward(channel: string, data: unknown): Result<number, AppError> {
    const windows = this.windows();
    windows.forEach((window) => window.send(EVENT_CHANNEL, { channel, data }));
    return ok(windows.length);
  }

  override serve(local: readonly Handler[], relay?: Relay): Result<Served, AppError> {
    const forwarded = relay ? relay.operations.map((operation) => relayed(operation, relay)) : [];
    const handlers = [...local, ...forwarded];
    const remote = new Set(forwarded);
    const channels = handlers.map((handler) => handler.contract.channel);
    const repeated = channels.find((channel, index) => channels.indexOf(channel) !== index);
    if (repeated !== undefined)
      return fail({
        code: 'repeated-channel',
        message: `O canal ${repeated} tem mais de um handler.`,
      });
    handlers.forEach((handler) =>
      this.registrar.handle(handler.contract.channel, (_event, raw) =>
        dispatch(handler, raw, { reading: remote.has(handler) }),
      ),
    );
    return ok({ channels });
  }
}
