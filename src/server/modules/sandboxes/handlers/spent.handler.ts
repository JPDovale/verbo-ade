import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SpentService } from '../services/spent.service';

type Operation = typeof sandboxesContract.spent;

/** `sandboxes:spent`: o consumo somado dos sandboxes do projeto no ar (sem gravar). */
export class SpentHandler implements Handler {
  readonly contract = sandboxesContract.spent;

  constructor(private readonly service: SpentService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const spent = await this.service.execute(input.project);
    return spent.ok ? ok({ spent: spent.value }) : spent;
  }
}
