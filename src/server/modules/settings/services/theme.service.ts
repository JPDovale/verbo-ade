import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** Troca o tema em `config/appearance.yaml`, mantendo o resto da aparência. */
export class ThemeService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(theme: string): Result<Appearance, AppError> {
    const current = this.layout.appearance();
    if (!current.ok) return current;
    return this.layout.saveAppearance({ ...current.value, theme });
  }
}
