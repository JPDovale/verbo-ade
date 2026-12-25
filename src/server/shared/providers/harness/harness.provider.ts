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
import type { HarnessDescriptor, HarnessModels } from '../../../../shared/schemas/harness.schema';
import type { McpInventory, McpServer } from '../../../../shared/schemas/mcp.schema';

/**
 * O sistema em que o servidor roda, como a montagem o lê (`process.platform`, `process.arch` e o
 * sufixo dos executáveis, `.exe` no Windows): o adapter acha com ele o binário nativo do harness.
 */
export interface HostSystem {
  readonly platform: string;
  readonly arch: string;
  readonly executable: string;
}

/**
 * Um harness de agentes, numa conta: cada chamada roda isolada na pasta da
 * conta. Todo adapter cumpre o mesmo contrato; num turno com fila de comandos (`turn.commands`),
 * cada comando de shell do agente espera a vez dele antes de rodar e avisa quando termina, pelo
 * mecanismo que o harness tiver.
 */
export abstract class HarnessProvider {
  /**
   * O que o harness declara ao app: o id, o nome, os modelos, as escolhas e as ferramentas dele. Os
   * modelos são os que `models` listou por último (antes disso, os que o adapter já conhece).
   */
  abstract readonly descriptor: HarnessDescriptor;
  /**
   * Os modelos que o harness oferece à conta agora, como ele mesmo os lista (um modelo novo chega
   * sem mudar o app): o descritor passa a declará-los.
   */
  abstract models(account: AccountEnvironment): Promise<Result<HarnessModels, AppError>>;
  abstract status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>>;
  /**
   * O login: o CLI mostra a URL do provedor e espera (ou volta sozinho pelo localhost). `remote`: a
   * interface que pede é de outra máquina, cujo navegador não alcança o `localhost` daqui.
   */
  abstract login(
    account: AccountEnvironment,
    remote: boolean,
  ): Promise<Result<SignInFlow, AppError>>;
  /** Uma pergunta de um turno, sem ferramentas: a resposta em texto. */
  abstract ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>>;
  /** Um turno de um chat, com ferramentas: cada evento sai por `emit`, na ordem em que chega. */
  abstract converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>>;
  /** O uso do plano da conta agora: as janelas (de 5 horas, semanal…) e se está no limite. */
  abstract usage(account: AccountEnvironment): Promise<Result<Quota, AppError>>;
  /** Os servidores MCP dados, como o provedor os vê na conta: se conectam e as ferramentas de cada um. */
  abstract tools(
    account: AccountEnvironment,
    servers: readonly McpServer[],
  ): Promise<Result<McpInventory[], AppError>>;
}
