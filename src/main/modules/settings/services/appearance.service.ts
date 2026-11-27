import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** A aparência guardada em `config/appearance.yaml` (sem nada guardado, a padrão). */
export class AppearanceService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(): Result<Appearance, AppError> {
    return this.layout.appearance();
  }
}
