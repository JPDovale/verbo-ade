import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance, Language } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** Troca o idioma da interface em `config/appearance.yaml`, mantendo o resto da aparência. */
export class LanguageService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(language: Language): Result<Appearance, AppError> {
    const current = this.layout.appearance();
    if (!current.ok) return current;
    return this.layout.saveAppearance({ ...current.value, language });
  }
}
