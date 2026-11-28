import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { StopService } from '../services/stop.service';

type Operation = typeof sandboxesContract.stop;

/** `sandboxes:stop`: para a aplicação do sandbox (a cópia e as portas ficam). */
export class StopHandler implements Handler {
  readonly contract = sandboxesContract.stop;

  constructor(private readonly service: StopService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
