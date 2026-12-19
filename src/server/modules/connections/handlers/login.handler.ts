import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { LoginService } from '../services/login.service';

type Operation = typeof connectionsContract.login;

/** `connections:login`: começa o login por assinatura de uma conta. */
export class LoginHandler implements Handler {
  readonly contract = connectionsContract.login;

  constructor(private readonly service: LoginService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id, input.remote ?? false);
  }
}
