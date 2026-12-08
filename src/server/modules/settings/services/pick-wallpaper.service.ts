import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance, Wallpaper } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';
import type { AppearanceService } from './appearance.service';

/**
 * Guarda a imagem de fundo em `config/` (no lugar da que houver) e a põe atrás das janelas: a
 * aparência passa a ter a imagem como fundo, e é ela que volta.
 */
export class PickWallpaperService {
  constructor(
    private readonly layout: LayoutRepository,
    private readonly appearance: AppearanceService,
  ) {}

  execute(wallpaper: Wallpaper): Result<Appearance, AppError> {
    const saved = this.layout.saveWallpaper(wallpaper);
    if (!saved.ok) return saved;
    return this.appearance.execute({ backdrop: 'image' });
  }
}
