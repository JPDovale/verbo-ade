import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { StateService } from '../services/state.service';

type Operation = typeof browserContract.state;

/** `browser:state`: as abas do navegador embutido. */
export class StateHandler implements Handler {
  readonly contract = browserContract.state;

  constructor(private readonly service: StateService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
