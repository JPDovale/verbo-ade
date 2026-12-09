import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { WallpaperService } from '../services/wallpaper.service';

type Operation = typeof settingsContract.wallpaper;

/** `settings:wallpaper`: a imagem de fundo guardada. */
export class WallpaperHandler implements Handler {
  readonly contract = settingsContract.wallpaper;

  constructor(private readonly service: WallpaperService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
