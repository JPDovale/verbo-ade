import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../shared/schemas/connection.schema';

/** O Claude Code, numa conta: cada chamada roda isolada na pasta da conta. */
export abstract class ClaudeCodeProvider {
  abstract status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>>;
  /** O login por assinatura (abre o navegador e espera o fim). */
  abstract login(account: AccountEnvironment): Promise<Result<string, AppError>>;
  /** Uma pergunta de um turno, sem ferramentas: a resposta em texto. */
  abstract ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>>;
}
