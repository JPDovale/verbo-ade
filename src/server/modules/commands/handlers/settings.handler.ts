import { commandsContract } from '../../../../shared/contracts/commands.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SettingsService } from '../services/settings.service';

type Operation = typeof commandsContract.settings;

/** `commands:settings`: a configuração da fila de comandos do projeto. */
export class SettingsHandler implements Handler {
  readonly contract = commandsContract.settings;

  constructor(private readonly service: SettingsService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.project));
  }
}
