import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

/** Um serviço do sistema que só registra o que pediram a ele (ou falha, roteirizado). */
export class RecordedMock extends ServicesProvider {
  readonly installs: Command[] = [];
  readonly refreshes: Command[] = [];
  uninstalls = 0;
  private present = false;

  constructor(private readonly failure?: AppError) {
    super();
  }

  override install(command: Command): Result<string, AppError> {
    if (this.failure) return fail(this.failure);
    this.installs.push(command);
    this.present = true;
    return ok('/servico/verbo');
  }

  override uninstall(): Result<string, AppError> {
    if (this.failure) return fail(this.failure);
    this.uninstalls += 1;
    this.present = false;
    return ok('/servico/verbo');
  }

  override installed(): Result<boolean, AppError> {
    return this.failure ? fail(this.failure) : ok(this.present);
  }

  override refresh(command: Command): Result<boolean, AppError> {
    if (this.failure) return fail(this.failure);
    this.refreshes.push(command);
    return ok(this.present);
  }
}
