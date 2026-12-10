import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { LauncherProvider, type Revival } from '../launcher.provider';

/** O roteiro do launcher: o que cada operação responde. */
export interface LauncherScript {
  readonly build?: Result<string, AppError>;
  readonly install?: Result<string, AppError>;
  readonly start?: Result<boolean, AppError>;
  readonly revive?: Result<Revival, AppError>;
  readonly stop?: Result<number, AppError>;
}

/** Um launcher que responde o roteiro e registra o que pediram a ele. */
export class ScriptedMock extends LauncherProvider {
  readonly calls: string[] = [];

  constructor(private readonly script: LauncherScript = {}) {
    super();
  }

  override build(): Result<string, AppError> {
    this.calls.push('build');
    return this.script.build ?? ok('b1');
  }

  override install(): Promise<Result<string, AppError>> {
    this.calls.push('install');
    return Promise.resolve(this.script.install ?? ok('instalado'));
  }

  override start(): Result<boolean, AppError> {
    this.calls.push('start');
    return this.script.start ?? ok(true);
  }

  override revive(): Promise<Result<Revival, AppError>> {
    this.calls.push('revive');
    return Promise.resolve(this.script.revive ?? ok('service'));
  }

  override stop(): Result<number, AppError> {
    this.calls.push('stop');
    return this.script.stop ?? ok(0);
  }
}
