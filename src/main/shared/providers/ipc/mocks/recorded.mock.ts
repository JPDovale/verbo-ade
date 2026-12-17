import type { AppError } from '../../../../../shared/kernel/error';
import { eventData, type DataOf, type Event } from '../../../../../shared/kernel/events';
import type { Handler } from '../../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { IpcProvider, type Served } from '../ipc.provider';

/** Um IPC sem janela nenhuma: registra o que foi empurrado a elas (e responde o erro dado, se houver). */
export class RecordedMock extends IpcProvider {
  /** Os eventos empurrados, em ordem: o canal e o que cada um carrega. */
  readonly sent: { readonly channel: string; readonly data: unknown }[] = [];

  constructor(private readonly failure?: AppError) {
    super();
  }

  override serve(handlers: readonly Handler[]): Result<Served, AppError> {
    return ok({ channels: handlers.map((handler) => handler.contract.channel) });
  }

  override publish<E extends Event>(event: E, data: DataOf<E>): Result<number, AppError> {
    const checked = eventData(event, data);
    return checked.ok ? this.forward(event.channel, checked.value) : checked;
  }

  override forward(channel: string, data: unknown): Result<number, AppError> {
    if (this.failure) return { ok: false, error: this.failure };
    this.sent.push({ channel, data });
    return ok(1);
  }
}
