import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { UsageService } from '../services/usage.service';

type Operation = typeof sandboxesContract.usage;

/** `sandboxes:usage`: o quanto cada sandbox do projeto gasta agora (CPU e memória, sem gravar). */
export class UsageHandler implements Handler {
  readonly contract = sandboxesContract.usage;

  constructor(private readonly service: UsageService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const usage = await this.service.execute(input.project);
    return usage.ok ? ok({ usage: usage.value }) : usage;
  }
}
