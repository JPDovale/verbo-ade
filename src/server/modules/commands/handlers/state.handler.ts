import { commandsContract } from '../../../../shared/contracts/commands.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { StateService } from '../services/state.service';

type Operation = typeof commandsContract.state;

/** `commands:state`: o que roda e o que espera na fila de comandos do projeto agora. */
export class StateHandler implements Handler {
  readonly contract = commandsContract.state;

  constructor(private readonly service: StateService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(ok(this.service.execute(input.project)));
  }
}
