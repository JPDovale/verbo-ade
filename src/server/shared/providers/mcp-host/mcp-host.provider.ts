import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { AppTool } from '../../../../shared/schemas/chat.schema';

/** Ferramentas do app expostas a um turno: o endereço do servidor MCP delas e como tirá-las. */
export interface Exposed {
  readonly url: string;
  readonly close: () => void;
}

/**
 * Um servidor MCP do próprio Verbo, nesta máquina: as ferramentas do app (a `delegate`, os testes)
 * de um turno ficam num endereço só dele, para um provedor que fala MCP (o Codex) chamá-las, numa
 * thread nova ou retomada.
 */
export abstract class McpHostProvider {
  abstract expose(tools: readonly AppTool[]): Promise<Result<Exposed, AppError>>;
}
