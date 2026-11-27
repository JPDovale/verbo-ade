import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Appearance } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** Troca o tema em `imago.yaml`, mantendo o resto das preferências. */
export class ThemeService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(theme: string): Result<Appearance, AppError> {
    const settings = this.layout.settings();
    if (!settings.ok) return settings;
    const appearance = { ...settings.value.appearance, theme };
    const saved = this.layout.save({ ...settings.value, appearance });
    return saved.ok ? ok(appearance) : saved;
  }
}
