import type { AppError } from '../../../../../shared/kernel/error';
import type { Handler } from '../../../../../shared/kernel/handler';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Network, Tls } from '../../../../../shared/schemas/host.schema';
import { TransportProvider, type Gate } from '../transport.provider';

/** Um pedido feito ao transporte de mentira. */
export type Call =
  | { readonly kind: 'listen'; readonly channels: string[]; readonly local: string }
  | { readonly kind: 'expose'; readonly network: Network | null; readonly tls: Tls | null }
  | { readonly kind: 'broadcast'; readonly name: string; readonly data: unknown }
  | { readonly kind: 'close' };

/**
 * Um transporte que só registra o que pediram a ele. Escutar o socket local falha com `listen` e
 * abrir a rede falha nos hosts roteirizados.
 */
export class RecordedMock extends TransportProvider {
  readonly calls: Call[] = [];
  gate: Gate | undefined;

  constructor(
    private readonly failures: {
      readonly listen?: AppError;
      readonly hosts?: Readonly<Record<string, AppError>>;
    } = {},
  ) {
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

  override expose(network: Network | null, tls: Tls | null): Promise<Result<string, AppError>> {
    this.calls.push({ kind: 'expose', network, tls });
    const failure = network?.enabled ? this.failures.hosts?.[network.host] : undefined;
    if (failure) return Promise.resolve(fail(failure));
    return Promise.resolve(
      ok(network?.enabled ? `${network.host}:${String(network.port)}` : 'off'),
    );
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
