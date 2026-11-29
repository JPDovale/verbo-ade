import { terminalsContract } from '../../../../shared/contracts/terminals.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { WriteService } from '../services/write.service';

type Operation = typeof terminalsContract.write;

/** `terminals:write`: o que a pessoa digitou. */
export class WriteHandler implements Handler {
  readonly contract = terminalsContract.write;

  constructor(private readonly service: WriteService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const written = this.service.execute(input.id, input.data);
    return Promise.resolve(written.ok ? ok({ id: written.value }) : written);
  }
}
