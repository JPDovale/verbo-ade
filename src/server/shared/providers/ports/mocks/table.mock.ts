import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { PortsProvider } from '../ports.provider';

/**
 * Portas de mentira: as `busy` estão ocupadas por outro programa, as outras livres; a aplicação
 * responde na hora (`answering`) ou nunca, e aí `ready` espera o `gone`. As portas em `silent` não
 * respondem nunca, mesmo com `answering` (a spec as tira e põe para um serviço cair ou voltar). As
 * conferências de livre ficam anotadas em `checked`, e as de saúde em `probed` (porta e caminho), na
 * ordem.
 */
export class TableMock extends PortsProvider {
  readonly checked: number[] = [];
  readonly probed: [number, string | null][] = [];
  readonly silent = new Set<number>();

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

  override probe(port: number, path: string | null): Promise<Result<boolean, AppError>> {
    this.probed.push([port, path]);
    return Promise.resolve(ok(this.answers(port)));
  }

  override async ready(
    port: number,
    _path: string | null,
    gone: Promise<unknown>,
  ): Promise<Result<boolean, AppError>> {
    if (this.answers(port)) return ok(true);
    await gone.catch(() => null);
    return ok(false);
  }

  private answers(port: number): boolean {
    return this.answering && !this.silent.has(port);
  }
}
