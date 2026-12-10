import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { PlaceService } from '../services/place.service';

type Operation = typeof browserContract.place;

/** `browser:place`: onde a aba dada aparece na janela do app. */
export class PlaceHandler implements Handler {
  readonly contract = browserContract.place;

  constructor(private readonly service: PlaceService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.bounds, input.tab));
  }
}
