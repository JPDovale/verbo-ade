import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AnswerService } from '../services/answer.service';

type Operation = typeof browserContract.answer;

/** `browser:answer`: a resposta da interface a um pedido ao navegador. */
export class AnswerHandler implements Handler {
  readonly contract = browserContract.answer;

  constructor(private readonly service: AnswerService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const delivered = this.service.execute(input.id, input.reply);
    return Promise.resolve(delivered.ok ? ok({ delivered: delivered.value }) : delivered);
  }
}
