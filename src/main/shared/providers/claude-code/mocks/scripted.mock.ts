import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import { ClaudeCodeProvider } from '../claude-code.provider';

/** Responde o roteiro recebido e anota cada chamada (o método, a conta e a pergunta). */
export class ScriptedMock extends ClaudeCodeProvider {
  readonly calls: {
    readonly method: 'status' | 'login' | 'ask';
    readonly account: AccountEnvironment;
    readonly question?: Question;
  }[] = [];

  constructor(
    private readonly script: {
      readonly status?: Result<SignInStatus, AppError>;
      readonly login?: Result<string, AppError>;
      readonly ask?: Result<string, AppError>;
    } = {},
  ) {
    super();
  }

  override status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>> {
    this.calls.push({ method: 'status', account });
    return Promise.resolve(this.script.status ?? ok({ signedIn: true, detail: 'Conectado.' }));
  }

  override login(account: AccountEnvironment): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'login', account });
    return Promise.resolve(this.script.login ?? ok('Login concluído.'));
  }

  override ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'ask', account, question });
    return Promise.resolve(this.script.ask ?? ok('ok'));
  }
}
