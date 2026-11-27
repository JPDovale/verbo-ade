import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { AnswerService } from '../services/answer.service';

type Operation = typeof connectionsContract.answer;

/** `connections:answer`: o código do provedor, de volta para o login em andamento. */
export class AnswerHandler implements Handler {
  readonly contract = connectionsContract.answer;

  constructor(private readonly service: AnswerService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id, input.code));
  }
}
