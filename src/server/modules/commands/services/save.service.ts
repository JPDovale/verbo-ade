import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { CommandQueue } from '../../../../shared/schemas/command.schema';
import type { SettingsRepository } from '../repositories/settings.repository';

/** Grava a configuração da fila de comandos de um projeto (vale a partir do próximo comando). */
export class SaveService {
  constructor(private readonly settings: SettingsRepository) {}

  execute(project: string, queue: CommandQueue): Result<CommandQueue, AppError> {
    return this.settings.write(project, queue);
  }
}
