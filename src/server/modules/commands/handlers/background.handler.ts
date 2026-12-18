import { commandsContract } from '../../../../shared/contracts/commands.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BackgroundService } from '../services/background.service';

type Operation = typeof commandsContract.background;

/** `commands:background`: os comandos em background de um chat, dos mais novos aos mais antigos. */
export class BackgroundHandler implements Handler {
  readonly contract = commandsContract.background;

  constructor(private readonly service: BackgroundService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(ok({ commands: this.service.execute(input.chat) }));
  }
}
