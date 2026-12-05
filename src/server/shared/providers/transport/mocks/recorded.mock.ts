import type { AppError } from '../../../../../shared/kernel/error';
import type { DataOf, Event } from '../../../../../shared/kernel/events';
import type { Handler } from '../../../../../shared/kernel/handler';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { TransportProvider, type Gate } from '../transport.provider';

/** Um pedido feito ao transporte de mentira. */
export type Call =
  | { readonly kind: 'listen'; readonly channels: string[]; readonly local: string }
  | { readonly kind: 'publish'; readonly name: string; readonly data: unknown }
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

  /** Os eventos publicados, na ordem (o canal e o que carregam). */
  get published(): { readonly name: string; readonly data: unknown }[] {
    return this.calls.flatMap((call) =>
      call.kind === 'publish' ? [{ name: call.name, data: call.data }] : [],
    );
  }

  override publish<E extends Event>(event: E, data: DataOf<E>): Result<number, AppError> {
    this.calls.push({ kind: 'publish', name: event.channel, data });
    return ok(0);
  }

  /** Os clientes que se apresentaram com cada capacidade (os dados ao mock). */
  readonly present = new Map<string, string[]>();
  private readonly arriving: {
    readonly capability: string;
    readonly listener: (client: string) => void;
  }[] = [];

  override audience(capability: string): Result<string[], AppError> {
    return ok(this.present.get(capability) ?? []);
  }

  override arrivals(
    capability: string,
    listener: (client: string) => void,
  ): Result<boolean, AppError> {
    this.arriving.push({ capability, listener });
    return ok(true);
  }

  /** Um cliente entra com a capacidade (como faria o `hello`). */
  arrive(capability: string, client: string): void {
    this.present.set(capability, [...(this.present.get(capability) ?? []), client]);
    this.arriving
      .filter((item) => item.capability === capability)
      .forEach((item) => item.listener(client));
  }

  override close(): Promise<Result<boolean, AppError>> {
    this.calls.push({ kind: 'close' });
    return Promise.resolve(ok(true));
  }
}
