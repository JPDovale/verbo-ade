import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { OpenerProvider } from '../opener.provider';

/** O `shell.openExternal` do Electron: entrega um endereço ao sistema. */
type Launch = (url: string) => Promise<void>;

/** O programa padrão do sistema para o endereço, aberto pelo Electron. */
export class SystemAdapter extends OpenerProvider {
  constructor(private readonly launch: Launch) {
    super();
  }

  override async open(url: string): Promise<Result<true, AppError>> {
    try {
      await this.launch(url);
      return ok(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'open-failed', message });
    }
  }
}
