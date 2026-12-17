import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { AddService } from '../services/add.service';

type Operation = typeof remotesContract.add;

/** `remotes:add`: guarda uma máquina remota, com um id que sai do nome. */
export class AddHandler implements Handler {
  readonly contract = remotesContract.add;

  constructor(private readonly service: AddService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
