import type { SignInFlow } from '../../../../shared/kernel/command';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Turn, TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../shared/schemas/connection.schema';
import type { McpInventory, McpServer } from '../../../../shared/schemas/mcp.schema';

/** O Codex, numa conta: cada chamada roda isolada na pasta da conta (`CODEX_HOME`). */
export abstract class CodexProvider {
  abstract status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>>;
  /** Um turno de um chat, na sandbox da pasta de trabalho: cada evento sai por `emit`. */
  abstract converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>>;
  /** O login com a conta do ChatGPT: o CLI mostra a URL e volta sozinho pelo localhost. */
  abstract login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>>;
  /** Uma pergunta de um turno, numa sandbox só de leitura: a resposta em texto. */
  abstract ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>>;
  /** O uso do plano da conta agora: as janelas (de 5 horas, semanal…) e se está no limite. */
  abstract usage(account: AccountEnvironment): Promise<Result<Quota, AppError>>;
  /** Os servidores MCP dados, como o provedor os vê na conta: se conectam e as ferramentas de cada um. */
  abstract tools(
    account: AccountEnvironment,
    servers: readonly McpServer[],
  ): Promise<Result<McpInventory[], AppError>>;
}
