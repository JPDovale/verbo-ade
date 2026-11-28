import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Calls, Chat } from '../../../../shared/schemas/chat.schema';
import type { TestToolsService } from '../../tests/services/test-tools.service';
import type { ContinueService } from './continue.service';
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
 * a conversa de um agente que parou (a `continue_agent`), num projeto com testes, pedir e
 * acompanhar os testes do código em que ele trabalha e a bancada: num projeto com a conta do GitHub
 * conectada, mandar a branch, abrir o pull request, esperar o CI e ler o GitHub; com uma interface
 * aberta, usar o navegador embutido.
 */
export class ToolsService {
  constructor(
    private readonly delegate: DelegateService,
    private readonly tests: TestToolsService,
    private readonly resume: ContinueService,
    private readonly bench: BenchService,
  ) {}

  execute(chat: Chat, launch: Launch): Result<Toolbox, AppError> {
    const calls = this.delegate.execute(chat, launch);
    if (!calls.ok) return calls;
    const resume = this.resume.execute(chat, launch);
    if (!resume.ok) return resume;
    const own = resume.value === null ? [] : [resume.value];
    return ok({
      calls: calls.value,
      tools: [...own, ...this.tests.execute(chat), ...this.bench.execute(chat)],
    });
  }
}
