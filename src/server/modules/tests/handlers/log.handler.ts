import { testsContract } from '../../../../shared/contracts/tests.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { LogService } from '../services/log.service';

type Operation = typeof testsContract.log;

/** `tests:log`: a saída de uma execução de testes. */
export class LogHandler implements Handler {
  readonly contract = testsContract.log;

  constructor(private readonly service: LogService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const log = this.service.execute(input.id, input.colored);
    return Promise.resolve(log.ok ? ok({ text: log.value }) : log);
  }
}
