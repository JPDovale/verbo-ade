import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { CloseService } from '../services/close.service';

type Operation = typeof browserContract.close;

/** `browser:close`: fecha uma aba. */
export class CloseHandler implements Handler {
  readonly contract = browserContract.close;

  constructor(private readonly service: CloseService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.tab));
  }
}
