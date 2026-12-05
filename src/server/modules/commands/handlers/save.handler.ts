import { commandsContract } from '../../../../shared/contracts/commands.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SaveService } from '../services/save.service';

type Operation = typeof commandsContract.save;

/** `commands:save`: grava a configuração da fila de comandos no `.verbo/commands.yaml` do projeto. */
export class SaveHandler implements Handler {
  readonly contract = commandsContract.save;

  constructor(private readonly service: SaveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { project, concurrency, queued } = input;
    return Promise.resolve(this.service.execute(project, { concurrency, queued }));
  }
}
