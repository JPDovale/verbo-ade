import { githubContract } from '../../../../shared/contracts/github.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { LoginService } from '../services/login.service';

type Operation = typeof githubContract.login;

/** `github:login`: começa o login de uma conta do GitHub. */
export class LoginHandler implements Handler {
  readonly contract = githubContract.login;

  constructor(private readonly service: LoginService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
