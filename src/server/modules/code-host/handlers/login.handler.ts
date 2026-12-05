import { codeHostContract } from '../../../../shared/contracts/code-host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { LoginService } from '../services/login.service';

type Operation = typeof codeHostContract.login;

/** `code-host:login`: começa o login de uma conta da hospedagem do código. */
export class LoginHandler implements Handler {
  readonly contract = codeHostContract.login;

  constructor(private readonly service: LoginService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
