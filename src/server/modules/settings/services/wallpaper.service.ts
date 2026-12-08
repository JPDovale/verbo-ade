import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Wallpaper } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** A imagem de fundo guardada em `config/` (sem nenhuma, `null`). */
export class WallpaperService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(): Result<Wallpaper | null, AppError> {
    return this.layout.wallpaper();
  }
}
