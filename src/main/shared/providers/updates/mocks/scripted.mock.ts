import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import type { UpdateState } from '../../../../../shared/schemas/update.schema';
import { UpdatesProvider } from '../updates.provider';

/** O roteiro do atualizador: o que cada operação responde. */
export interface UpdaterScript {
  readonly state?: Result<UpdateState, AppError>;
  readonly check?: Result<UpdateState, AppError>;
  readonly install?: Result<boolean, AppError>;
}

const IDLE: UpdateState = {
  status: 'idle',
  current: '1.0.0',
  version: null,
  progress: null,
  detail: null,
};

/** Um atualizador que responde o roteiro (sem roteiro, nada novo) e registra o que pediram a ele. */
export class ScriptedMock extends UpdatesProvider {
  readonly calls: string[] = [];

  constructor(private readonly script: UpdaterScript = {}) {
    super();
  }

  override state(): Result<UpdateState, AppError> {
    this.calls.push('state');
    return this.script.state ?? ok(IDLE);
  }

  override check(): Promise<Result<UpdateState, AppError>> {
    this.calls.push('check');
    return Promise.resolve(this.script.check ?? ok(IDLE));
  }

  override install(): Result<boolean, AppError> {
    this.calls.push('install');
    return this.script.install ?? ok(true);
  }

  /** Quem ouve as mudanças, e como fazer uma acontecer (como faria o app de verdade). */
  private readonly listeners: (() => void)[] = [];

  override watch(listener: () => void): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  change(): void {
    this.listeners.forEach((listener) => listener());
  }
}
