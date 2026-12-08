import type { RunsRepository } from './repositories/runs.repository';
import type { IterateService } from './services/iterate.service';
import type { IteratingService } from './services/iterating.service';
import type { LinkService } from './services/link.service';
import type { PullsService } from './services/pulls.service';
import type { StartService } from './services/start.service';

/** As execuções das métricas em andamento: as chamadas, os turnos da pessoa e as tarefas. */
export type RunsPort = Pick<
  RunsRepository,
  | 'conclude'
  | 'evals'
  | 'finish'
  | 'has'
  | 'hasHumanTurn'
  | 'humanAnswer'
  | 'humanEnd'
  | 'humanStart'
  | 'rounds'
  | 'turn'
>;

/** A chamada de um agente começando, na tarefa que ela herda (ou numa nova). */
type StartPort = Pick<StartService, 'execute'>;

/** A execução de iteração da conversa da pessoa começando. */
export type IteratePort = Pick<IterateService, 'execute'>;

/** Se a conversa da pessoa itera numa worktree. */
export type IteratingPort = Pick<IteratingService, 'execute'>;

/** As execuções que os chats acompanham: o registro e os services que começam e iteram as conversas. */
export interface ExecutionsPort {
  readonly runs: RunsPort;
  readonly start: StartPort;
  readonly iterate: IteratePort;
  readonly iterating: IteratingPort;
}

/** O trabalho dos subagentes, somado na chamada de quem os chamou. */
export type AidPort = Pick<RunsRepository, 'aid'>;

/** A ligação de um pull request ao chat e à tarefa dele. */
export type LinkPort = LinkService;

/** Os pull requests ligados às tarefas. */
export type PullsPort = Pick<PullsService, 'execute'>;
