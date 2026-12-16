import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import type { RemoteAddress, RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import { TunnelProvider, type Trust, type TunnelDiagnosis } from '../tunnel.provider';

/** O roteiro do túnel: o que cada operação responde. */
export interface TunnelScript {
  readonly probe?: Result<RemoteProbe, AppError>;
  readonly trust?: Result<Trust, AppError>;
  readonly diagnosis?: Result<TunnelDiagnosis | null, AppError>;
  readonly backoff?: Result<number | null, AppError>;
}

const READY: RemoteProbe = {
  outcome: 'ready',
  detail: '',
  keys: [],
  changed: false,
  server: { id: 'srv-remote', name: 'remota', version: '1.0.0', build: 'b1' },
};

/** Um túnel que responde o roteiro (sem roteiro, tudo certo) e registra o que pediram a ele. */
export class ScriptedMock extends TunnelProvider {
  readonly calls: unknown[] = [];

  constructor(private readonly script: TunnelScript = {}) {
    super();
  }

  override probe(address: RemoteAddress): Promise<Result<RemoteProbe, AppError>> {
    this.calls.push(['probe', address]);
    return Promise.resolve(this.script.probe ?? ok(READY));
  }

  override trust(
    address: RemoteAddress,
    fingerprints: readonly string[],
  ): Promise<Result<Trust, AppError>> {
    this.calls.push(['trust', address, fingerprints]);
    return Promise.resolve(this.script.trust ?? ok({ trusted: true }));
  }

  override diagnosis(address: RemoteAddress): Result<TunnelDiagnosis | null, AppError> {
    this.calls.push(['diagnosis', address]);
    return this.script.diagnosis ?? ok(null);
  }

  override backoff(address: RemoteAddress, attempts: number): Result<number | null, AppError> {
    this.calls.push(['backoff', address, attempts]);
    return this.script.backoff ?? ok(1_000);
  }

  override forget(address: RemoteAddress): Result<boolean, AppError> {
    this.calls.push(['forget', address]);
    return ok(true);
  }

  override stop(): Result<number, AppError> {
    this.calls.push(['stop']);
    return ok(0);
  }
}
