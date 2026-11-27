import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { TestService } from '../services/test.service';

type Operation = typeof connectionsContract.test;

/** `connections:test`: testa uma conta com uma pergunta curta. */
export class TestHandler implements Handler {
  readonly contract = connectionsContract.test;

  constructor(private readonly service: TestService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input);
  }
}
