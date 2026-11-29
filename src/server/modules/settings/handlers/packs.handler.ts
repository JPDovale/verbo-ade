import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { PacksService } from '../services/packs.service';

type Operation = typeof settingsContract.packs;

/** `settings:packs`: os pacotes de ícones do usuário. */
export class PacksHandler implements Handler {
  readonly contract = settingsContract.packs;

  constructor(private readonly service: PacksService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
