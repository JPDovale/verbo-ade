import { commandsContract } from '../../../../shared/contracts/commands.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { HaltService } from '../services/halt.service';

type Operation = typeof commandsContract.halt;

/** `commands:halt`: a pessoa para um comando em background (o grupo inteiro) e recebe o estado final. */
export class HaltHandler implements Handler {
  readonly contract = commandsContract.halt;

  constructor(private readonly service: HaltService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id, { by: 'person' });
  }
}
