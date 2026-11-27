import type { SignInFlow } from '../../../../shared/kernel/command';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Turn, TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../shared/schemas/connection.schema';

/** O Claude Code, numa conta: cada chamada roda isolada na pasta da conta. */
export abstract class ClaudeCodeProvider {
  abstract status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>>;
  /** O login por assinatura: o CLI mostra a URL do provedor e espera (aceita um código colado). */
  abstract login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>>;
  /** Uma pergunta de um turno, sem ferramentas: a resposta em texto. */
  abstract ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>>;
  /** Um turno de um chat, com ferramentas: cada evento sai por `emit`, na ordem em que chega. */
  abstract converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>>;
}
