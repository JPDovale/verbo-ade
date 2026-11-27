import { windowContract } from '../../../../shared/contracts/window.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ControlService } from '../services/control.service';

type Operation = typeof windowContract.close;

/** `window:close`: fecha a janela. */
export class CloseHandler implements Handler {
  readonly contract = windowContract.close;

  constructor(private readonly service: ControlService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute('close'));
  }
}
