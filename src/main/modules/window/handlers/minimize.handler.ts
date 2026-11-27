import { windowContract } from '../../../../shared/contracts/window.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ControlService } from '../services/control.service';

type Operation = typeof windowContract.minimize;

/** `window:minimize`: minimiza a janela. */
export class MinimizeHandler implements Handler {
  readonly contract = windowContract.minimize;

  constructor(private readonly service: ControlService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute('minimize'));
  }
}
