import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SaveService } from '../services/save.service';

type Operation = typeof triggersContract.save;

/** `triggers:save`: grava um gatilho do projeto (um novo já sai ligado para quem o criou). */
export class SaveHandler implements Handler {
  readonly contract = triggersContract.save;

  constructor(private readonly service: SaveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
