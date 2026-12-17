import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { FocusService } from '../services/focus.service';

type Operation = typeof remotesContract.focus;

/** `remotes:focus`: a máquina que recebe as chamadas da interface daqui em diante. */
export class FocusHandler implements Handler {
  readonly contract = remotesContract.focus;

  constructor(private readonly service: FocusService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.machine));
  }
}
