import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { OpenService } from '../services/open.service';

type Operation = typeof browserContract.open;

/** `browser:open`: abre uma aba da pessoa. */
export class OpenHandler implements Handler {
  readonly contract = browserContract.open;

  constructor(private readonly service: OpenService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.url));
  }
}
