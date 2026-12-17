import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AlignService } from '../services/align.service';

type Operation = typeof remotesContract.align;

/** `remotes:align`: pede de novo, agora, que o servidor de uma remota fique na versão da interface. */
export class AlignHandler implements Handler {
  readonly contract = remotesContract.align;

  constructor(private readonly service: AlignService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const aligned = await this.service.execute({ machine: input.machine, cause: 'asked' });
    return aligned.ok ? ok({ machine: input.machine }) : aligned;
  }
}
