import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { PickWallpaperService } from '../services/pick-wallpaper.service';

type Operation = typeof settingsContract.pickWallpaper;

/** `settings:pickWallpaper`: guarda a imagem de fundo e a põe atrás das janelas. */
export class PickWallpaperHandler implements Handler {
  readonly contract = settingsContract.pickWallpaper;

  constructor(private readonly service: PickWallpaperService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.wallpaper));
  }
}
