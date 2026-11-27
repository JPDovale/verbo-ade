import { windowContract } from '../../../../shared/contracts/window.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { StateService } from '../services/state.service';

type Operation = typeof windowContract.state;

/** `window:state`: se a janela está maximizada. */
export class StateHandler implements Handler {
  readonly contract = windowContract.state;

  constructor(private readonly service: StateService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
