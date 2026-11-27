import { hostContract } from '../../../../shared/contracts/host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { RestartService } from '../services/restart.service';

type Operation = typeof hostContract.restart;

/** `host:restart`: reinicia o servidor quando nenhum turno está rodando. */
export class RestartHandler implements Handler {
  readonly contract = hostContract.restart;

  constructor(private readonly service: RestartService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
