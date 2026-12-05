import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { CommandQueue } from '../../../../shared/schemas/command.schema';
import type { SettingsRepository } from '../repositories/settings.repository';

/** A configuração da fila de comandos de um projeto. */
export class SettingsService {
  constructor(private readonly settings: SettingsRepository) {}

  execute(project: string): Result<CommandQueue, AppError> {
    return this.settings.read(project);
  }
}
