import { terminalsContract } from '../../../../shared/contracts/terminals.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ReadService } from '../services/read.service';

type Operation = typeof terminalsContract.read;

/** `terminals:read`: a saída nova de uma sessão (espera por ela quando não há). */
export class ReadHandler implements Handler {
  readonly contract = terminalsContract.read;

  constructor(private readonly service: ReadService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id, input.from);
  }
}
