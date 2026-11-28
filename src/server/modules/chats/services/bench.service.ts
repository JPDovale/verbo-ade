import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import type { ToolsService as GithubToolsService } from '../../github/services/tools.service';
import type { ToolsService as SandboxToolsService } from '../../sandboxes/services/tools.service';
import type { ReadService } from './read.service';

/**
 * A bancada de um chat: as ferramentas de outros módulos que dependem de onde ele está, o GitHub (num
 * projeto com a conta conectada), o navegador embutido (enquanto uma interface o oferece), o
 * sandbox da cópia de trabalho (numa tarefa com uma) e a leitura das outras conversas do projeto.
 */
export class BenchService {
  constructor(
    private readonly github: GithubToolsService,
    private readonly browser: BrowserToolsService,
    private readonly sandbox: SandboxToolsService,
    private readonly read: ReadService,
  ) {}

  execute(chat: Chat): AppTool[] {
    return [
      ...this.github.execute(chat),
      ...this.browser.execute(chat),
      ...this.sandbox.execute(chat),
      ...[this.read.execute(chat)].filter((tool) => tool !== null),
    ];
  }
}
