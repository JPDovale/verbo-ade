import { AnswerHandler } from '../modules/browser/handlers/answer.handler';
import { RelayRepository } from '../modules/browser/repositories/relay.repository';
import { AnswerService } from '../modules/browser/services/answer.service';
import { DriveService } from '../modules/browser/services/drive.service';
import { ToolsService } from '../modules/browser/services/tools.service';
import type { Assembled, Base } from './base';

/** O que o navegador embutido expõe: as ferramentas dele para os chats. */
export interface Browser {
  readonly tools: ToolsService;
}

/**
 * O navegador embutido: ele mora na interface, e os agentes o pilotam pelo revezamento (a interface
 * espera os pedidos e devolve as respostas). As ferramentas dele entram nos chats enquanto uma
 * interface o oferece.
 */
export function browser(base: Base): Assembled<Browser> {
  const relay = new RelayRepository(base.transport);
  return {
    handlers: [new AnswerHandler(new AnswerService(relay))],
    jobs: [],
    exports: { tools: new ToolsService(relay, new DriveService(relay, base.clock)) },
  };
}
