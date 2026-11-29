import { terminalsContract } from '../../../../shared/contracts/terminals.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { OpenService } from '../services/open.service';

type Operation = typeof terminalsContract.open;

/** `terminals:open`: abre um shell num sandbox. */
export class OpenHandler implements Handler {
  readonly contract = terminalsContract.open;

  constructor(private readonly service: OpenService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { sandbox, cols, rows } = input;
    return Promise.resolve(this.service.execute(sandbox, { cols, rows }));
  }
}
