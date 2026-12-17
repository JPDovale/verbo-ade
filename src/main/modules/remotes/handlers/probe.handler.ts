import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ProbeService } from '../services/probe.service';

type Operation = typeof remotesContract.probe;

/** `remotes:probe`: testa um endereço pelo `ssh`, sem guardar nada. */
export class ProbeHandler implements Handler {
  readonly contract = remotesContract.probe;

  constructor(private readonly service: ProbeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input);
  }
}
