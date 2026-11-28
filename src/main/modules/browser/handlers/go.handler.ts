import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { GoService } from '../services/go.service';

type Operation = typeof browserContract.go;

/** `browser:go`: leva uma aba a um endereço, ou anda no histórico. */
export class GoHandler implements Handler {
  readonly contract = browserContract.go;

  constructor(private readonly service: GoService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.tab, input.to));
  }
}
