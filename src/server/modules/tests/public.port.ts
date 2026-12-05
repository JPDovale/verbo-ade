import type { EvalsService } from './services/evals.service';
import type { TestToolsService } from './services/test-tools.service';

/** As ferramentas da fila de testes, para os chats. */
export type TestToolsPort = Pick<TestToolsService, 'execute'>;

/** Os evals de um agente, rodados a cada rodada dele. */
export type EvalsPort = Pick<EvalsService, 'execute'>;
