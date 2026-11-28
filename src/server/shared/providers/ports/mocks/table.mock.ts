import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { PortsProvider } from '../ports.provider';

/**
 * Portas de mentira: as `busy` estão ocupadas por outro programa, as outras livres; a aplicação
 * responde na hora (`answering`) ou nunca, e aí `ready` espera o `gone`. As conferências ficam
 * anotadas em `checked`, na ordem.
 */
export class TableMock extends PortsProvider {
  readonly checked: number[] = [];

  constructor(
    private readonly busy: readonly number[] = [],
    private readonly answering = true,
  ) {
    super();
  }

  override free(port: number): Promise<Result<boolean, AppError>> {
    this.checked.push(port);
    return Promise.resolve(ok(!this.busy.includes(port)));
  }

  override async ready(_port: number, gone: Promise<unknown>): Promise<Result<boolean, AppError>> {
    if (this.answering) return ok(true);
    await gone.catch(() => null);
    return ok(false);
  }
}
