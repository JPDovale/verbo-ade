import type { SignInFlow } from '../../../../shared/kernel/command';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../shared/schemas/connection.schema';

/** O Codex, numa conta: cada chamada roda isolada na pasta da conta (`CODEX_HOME`). */
export abstract class CodexProvider {
  abstract status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>>;
  /** O login com a conta do ChatGPT: o CLI mostra a URL e volta sozinho pelo localhost. */
  abstract login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>>;
  /** Uma pergunta de um turno, numa sandbox só de leitura: a resposta em texto. */
  abstract ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>>;
}
