import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { HaltService } from '../services/halt.service';

type Operation = typeof sandboxesContract.halt;

/** `sandboxes:halt`: para só os containers dos serviços dados do sandbox. */
export class HaltHandler implements Handler {
  readonly contract = sandboxesContract.halt;

  constructor(private readonly service: HaltService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const halted = await this.service.execute(input.id, input.services);
    return halted.ok ? ok({ id: input.id, halted: [...halted.value] }) : halted;
  }
}
