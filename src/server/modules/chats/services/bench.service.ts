import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import type { ToolsService as GithubToolsService } from '../../github/services/tools.service';

/**
 * A bancada de um chat: as ferramentas de outros módulos que dependem de onde ele está, o GitHub (num
 * projeto com a conta conectada) e o navegador embutido (enquanto uma interface o oferece).
 */
export class BenchService {
  constructor(
    private readonly github: GithubToolsService,
    private readonly browser: BrowserToolsService,
  ) {}

  execute(chat: Chat): AppTool[] {
    return [...this.github.execute(chat), ...this.browser.execute(chat)];
  }
}
