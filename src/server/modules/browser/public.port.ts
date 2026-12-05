import type { ToolsService } from './services/tools.service';

/** As ferramentas do navegador embutido, para a bancada dos chats. */
export type BrowserToolsPort = Pick<ToolsService, 'execute'>;
