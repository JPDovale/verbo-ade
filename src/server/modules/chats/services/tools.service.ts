import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Calls, Chat } from '../../../../shared/schemas/chat.schema';
import type { TestToolsService } from '../../tests/services/test-tools.service';
import type { AidesService } from './aides.service';
import type { Launch } from '../../../../shared/schemas/chat.schema';
import type { BenchService } from './bench.service';
import type { DelegateService } from './delegate.service';

/** As ferramentas do app num turno: a `delegate` (se o chat delega) e as outras. */
export interface Toolbox {
  readonly calls: Calls | null;
  readonly tools: readonly AppTool[];
}

/**
 * As ferramentas do app que o turno de um chat leva: a quem ele delega (o `DelegateService`), retomar
 * a conversa de um agente que parou e passar partes do trabalho a subagentes (o `AidesService`),
 * num projeto com testes, pedir e
 * acompanhar os testes do código em que ele trabalha e a bancada: num projeto com a conta do GitHub
 * conectada, mandar a branch, abrir o pull request, esperar o CI e ler o GitHub; com uma interface
 * aberta, usar o navegador embutido.
 * Um subagente fica só com os testes e a bancada: não delega, não retoma agentes nem chama subagentes.
 */
export class ToolsService {
  constructor(
    private readonly delegate: DelegateService,
    private readonly tests: TestToolsService,
    private readonly aides: AidesService,
    private readonly bench: BenchService,
  ) {}

  async execute(chat: Chat, launch: Launch): Promise<Result<Toolbox, AppError>> {
    const shared = [...(await this.tests.execute(chat)), ...this.bench.execute(chat)];
    if (chat.subagent !== undefined) return ok({ calls: null, tools: shared });
    const calls = this.delegate.execute(chat, launch);
    if (!calls.ok) return calls;
    const own = this.aides.execute(chat, launch);
    if (!own.ok) return own;
    return ok({ calls: calls.value, tools: [...own.value, ...shared] });
  }
}
