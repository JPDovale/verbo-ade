import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { WaitService } from '../services/wait.service';

type Operation = typeof browserContract.wait;

/** `browser:wait`: a interface espera o próximo pedido dos agentes ao navegador. */
export class WaitHandler implements Handler {
  readonly contract = browserContract.wait;

  constructor(private readonly service: WaitService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.pilot);
  }
}
