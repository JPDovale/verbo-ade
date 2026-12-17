import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { LifecycleProvider, type Identity } from '../lifecycle.provider';

/** O que o processo de mentira é por padrão. */
const IDENTITY: Identity = {
  version: '1.2.3',
  build: 'b1',
  hostname: 'maquina',
  releases: null,
  root: null,
};

/** Como o processo de mentira sobe de novo por padrão. */
const COMMAND: Command = { exec: '/usr/bin/node', args: ['server.js'], env: {} };

/** Um processo parado numa identidade; anota quantas vezes pediram para reiniciar. */
export class FixedMock extends LifecycleProvider {
  restarts = 0;

  constructor(
    private readonly running: Identity = IDENTITY,
    private readonly failures: {
      readonly identity?: AppError;
      readonly command?: AppError;
      readonly restart?: AppError;
    } = {},
    private readonly how: Command = COMMAND,
  ) {
    super();
  }

  override identity(): Result<Identity, AppError> {
    return this.failures.identity ? fail(this.failures.identity) : ok(this.running);
  }

  override command(): Result<Command, AppError> {
    return this.failures.command ? fail(this.failures.command) : ok(this.how);
  }

  override restart(): Result<boolean, AppError> {
    if (this.failures.restart) return fail(this.failures.restart);
    this.restarts += 1;
    return ok(true);
  }
}
