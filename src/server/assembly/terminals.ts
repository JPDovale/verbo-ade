import { ok } from '../../shared/kernel/result';
import { CloseHandler } from '../modules/terminals/handlers/close.handler';
import { ListHandler } from '../modules/terminals/handlers/list.handler';
import { OpenHandler } from '../modules/terminals/handlers/open.handler';
import { ReadHandler } from '../modules/terminals/handlers/read.handler';
import { ResizeHandler } from '../modules/terminals/handlers/resize.handler';
import { WriteHandler } from '../modules/terminals/handlers/write.handler';
import { SessionsRepository } from '../modules/terminals/repositories/sessions.repository';
import { CloseService } from '../modules/terminals/services/close.service';
import { EnvironService } from '../modules/terminals/services/environ.service';
import { ListService } from '../modules/terminals/services/list.service';
import { OpenService } from '../modules/terminals/services/open.service';
import { ReadService } from '../modules/terminals/services/read.service';
import { ResizeService } from '../modules/terminals/services/resize.service';
import { ShutdownService } from '../modules/terminals/services/shutdown.service';
import { WriteService } from '../modules/terminals/services/write.service';
import { inheritedEnv } from '../shared/config/env';
import { NodePtyAdapter } from '../shared/providers/terminal/adapters/node-pty.adapter';
import type { Assembled, Base } from './base';
import type { Sandboxes } from './sandboxes';
import { terminalShell } from './system';

/**
 * Os terminais dos sandboxes: um shell (PTY) na pasta de um deles, com o ambiente da aplicação. As
 * sessões ficam na memória e saem junto com o servidor. Não expõe nada.
 */
export function terminals(
  base: Base,
  { records, plans, stage }: Pick<Sandboxes, 'records' | 'plans' | 'stage'>,
): Assembled<null> {
  const sessions = new SessionsRepository(base.clock, base.transport);
  const shutdown = new ShutdownService(sessions);
  const pty = new NodePtyAdapter(inheritedEnv(), terminalShell(inheritedEnv()));
  return {
    handlers: [
      new ListHandler(new ListService(records, sessions)),
      new OpenHandler(new OpenService(records, new EnvironService(plans, stage), pty, sessions)),
      new ReadHandler(new ReadService(sessions)),
      new WriteHandler(new WriteService(sessions)),
      new ResizeHandler(new ResizeService(sessions)),
      new CloseHandler(new CloseService(sessions)),
    ],
    jobs: [
      {
        name: 'terminals',
        start: () => Promise.resolve(ok('prontos')),
        stop: () => {
          const closed = shutdown.execute();
          return Promise.resolve(
            closed.ok ? ok(`${String(closed.value)} terminal(is) fechado(s)`) : closed,
          );
        },
      },
    ],
    exports: null,
  };
}
