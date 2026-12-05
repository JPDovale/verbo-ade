import type { RunsRepository } from './repositories/runs.repository';
import type { LinkService } from './services/link.service';
import type { PullsService } from './services/pulls.service';

/** As execuções das métricas em andamento: as chamadas dos agentes, os turnos e as iterações. */
export type RunsPort = Pick<
  RunsRepository,
  | 'conclude'
  | 'has'
  | 'start'
  | 'hasHumanTurn'
  | 'finish'
  | 'humanAnswer'
  | 'humanEnd'
  | 'humanStart'
  | 'iterates'
  | 'iterate'
  | 'rounds'
  | 'evals'
  | 'turn'
>;

/** A ligação de um pull request ao chat e à tarefa dele. */
export type LinkPort = LinkService;

/** Os pull requests ligados às tarefas. */
export type PullsPort = Pick<PullsService, 'execute'>;
