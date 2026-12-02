import { updatesContract } from '../../../../shared/contracts/updates.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { StateService } from '../services/state.service';

type State = typeof updatesContract.state;

/** `updates:state`: em que pé está a atualização do app. */
export class StateHandler implements Handler {
  readonly contract = updatesContract.state;

  constructor(private readonly service: StateService) {}

  handle(_input: InputOf<State>): Promise<Result<OutputOf<State>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
