import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { IterateService } from './iterate.service';
import type { ToolsService } from './tools.service';

/** Quem dá ferramentas a um chat. */
type ToolSourceService = Pick<ToolsService | IterateService, 'execute'>;

/**
 * As ferramentas de sandbox de um chat, juntas: subir, ver e parar a aplicação (`sandbox_*`) e, no
 * chat da pessoa fora de uma worktree, criar uma para iterar (`create_worktree`).
 */
export class ToolboxService {
  constructor(
    private readonly tools: ToolSourceService,
    private readonly iterate: ToolSourceService,
  ) {}

  execute(chat: Chat): AppTool[] {
    return [...this.tools.execute(chat), ...this.iterate.execute(chat)];
  }
}
