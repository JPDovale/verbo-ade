import { terminalsContract } from '../../../../shared/contracts/terminals.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { CloseService } from '../services/close.service';

type Operation = typeof terminalsContract.close;

/** `terminals:close`: fecha uma sessão. */
export class CloseHandler implements Handler {
  readonly contract = terminalsContract.close;

  constructor(private readonly service: CloseService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const closed = this.service.execute(input.id);
    return Promise.resolve(closed.ok ? ok({ id: closed.value }) : closed);
  }
}
