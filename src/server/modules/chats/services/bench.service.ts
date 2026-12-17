import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ReviewToolsService } from './review-tools.service';
import type { DossierService } from './dossier.service';
import type { BrowserToolsPort } from '../../browser/public.port';
import type { ToolboxPort } from '../../sandboxes/public.port';

/** As ferramentas da hospedagem (as de pull request, as das issues e, no chat que revisa um, as da revisão). */
type HostBenchService = Pick<ReviewToolsService, 'execute'>;

/** As ferramentas de sandbox (a caixa toda, ou só as `sandbox_*`). */
type SandboxBenchService = Pick<ToolboxPort, 'execute'>;

/**
 * A bancada de um chat: as ferramentas de outros módulos que dependem de onde ele está, o GitHub (num
 * projeto com a conta conectada; no chat que revisa um pull request, também publicar a revisão e o merge), o navegador embutido (enquanto uma interface o oferece), o
 * sandbox da cópia de trabalho (numa tarefa com uma) e, no chat da pessoa fora de uma worktree,
 * criar uma para iterar; e o dossiê da execução (a leitura das outras conversas do projeto e a spec
 * da tarefa, que vai junto no pull request).
 */
export class BenchService {
  constructor(
    private readonly github: HostBenchService,
    private readonly browser: BrowserToolsPort,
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
