import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Appearance } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** A aparência guardada em `imago.yaml` (sem nada guardado, a padrão). */
export class AppearanceService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(): Result<Appearance, AppError> {
    const settings = this.layout.settings();
    return settings.ok ? ok(settings.value.appearance ?? {}) : settings;
  }
}
