import type { AppError } from '../../../../../shared/kernel/error';
import type { Handler } from '../../../../../shared/kernel/handler';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { TransportProvider, type Gate } from '../transport.provider';

/** Um pedido feito ao transporte de mentira. */
export type Call =
  | { readonly kind: 'listen'; readonly channels: string[]; readonly local: string }
  | { readonly kind: 'broadcast'; readonly name: string; readonly data: unknown }
  | { readonly kind: 'close' };

/** Um transporte que só registra o que pediram a ele. Escutar o socket local falha com `listen`. */
export class RecordedMock extends TransportProvider {
  readonly calls: Call[] = [];
  gate: Gate | undefined;

  constructor(private readonly failures: { readonly listen?: AppError } = {}) {
    super();
  }

  override listen(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<string, AppError>> {
    this.calls.push({
      kind: 'listen',
      channels: handlers.map((handler) => handler.contract.channel),
      local,
    });
    this.gate = gate;
    return Promise.resolve(this.failures.listen ? fail(this.failures.listen) : ok(local));
  }

  override broadcast(name: string, data: unknown): Result<number, AppError> {
    this.calls.push({ kind: 'broadcast', name, data });
    return ok(0);
  }

  override close(): Promise<Result<boolean, AppError>> {
    this.calls.push({ kind: 'close' });
    return Promise.resolve(ok(true));
  }
}
