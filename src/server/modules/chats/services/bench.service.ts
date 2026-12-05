import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import type { ToolsService as GithubToolsService } from '../../code-host/services/tools.service';
import type { ToolboxService } from '../../sandboxes/services/toolbox.service';
import type { DossierService } from './dossier.service';

/** As ferramentas de sandbox (a caixa toda, ou só as `sandbox_*`). */
type SandboxBenchService = Pick<ToolboxService, 'execute'>;

/**
 * A bancada de um chat: as ferramentas de outros módulos que dependem de onde ele está, o GitHub (num
 * projeto com a conta conectada), o navegador embutido (enquanto uma interface o oferece), o
 * sandbox da cópia de trabalho (numa tarefa com uma) e, no chat da pessoa fora de uma worktree,
 * criar uma para iterar; e o dossiê da execução (a leitura das outras conversas do projeto e a spec
 * da tarefa, que vai junto no pull request).
 */
export class BenchService {
  constructor(
    private readonly github: GithubToolsService,
    private readonly browser: BrowserToolsService,
    private readonly sandbox: SandboxBenchService,
    private readonly dossier: DossierService,
  ) {}

  execute(chat: Chat): AppTool[] {
    return this.dossier.execute(chat, [
      ...this.github.execute(chat),
      ...this.browser.execute(chat),
      ...this.sandbox.execute(chat),
    ]);
  }
}
