import type { Job } from '../../shared/kernel/job';
import type { Handler } from '../../shared/kernel/handler';
import { ok } from '../../shared/kernel/result';
import { AbandonHandler } from '../modules/chats/handlers/abandon.handler';
import { ArchiveHandler } from '../modules/chats/handlers/archive.handler';
import type { TranscriptsRepository } from '../modules/chats/repositories/transcripts.repository';
import type { TurnsRepository } from '../modules/chats/repositories/turns.repository';
import { AbandonService } from '../modules/chats/services/abandon.service';
import { ArchiveService } from '../modules/chats/services/archive.service';
import type { RecoverService } from '../modules/chats/services/recover.service';
import type { TaskService } from '../modules/chats/services/task.service';
import type { PullsRepository } from '../modules/metrics/repositories/pulls.repository';
import type { RecordsRepository } from '../modules/metrics/repositories/records.repository';
import type { RunsRepository } from '../modules/metrics/repositories/runs.repository';
import { PullsService } from '../modules/metrics/services/pulls.service';
import type { ClockProvider } from '../shared/providers/clock/clock.provider';

/** O que guardar e encerrar os chats precisa: o histórico, os turnos, os PRs ligados e a hora. */
interface Shelf {
  readonly transcripts: TranscriptsRepository;
  readonly turns: TurnsRepository;
  readonly clock: ClockProvider;
  readonly pulls: PullsRepository;
  readonly metrics: RecordsRepository;
}

/**
 * Arquivar e abandonar os chats: só a vista e a marca da tarefa, sem mexer nas métricas (o PR aberto
 * da tarefa, lido delas, impede o arquivamento).
 */
export function shelfHandlers({ transcripts, turns, clock, pulls, metrics }: Shelf): Handler[] {
  return [
    new ArchiveHandler(
      new ArchiveService(transcripts, turns, new PullsService(pulls, metrics), clock),
    ),
    new AbandonHandler(new AbandonService(transcripts, turns, clock)),
  ];
}

/**
 * Ao subir, retoma os turnos que o servidor deixou no meio e encerra as execuções das métricas que
 * não voltam.
 */
export function recoveryJob(
  recover: RecoverService,
  tasks: TaskService,
  runs: RunsRepository,
): Job {
  return {
    name: 'recover',
    start: () => {
      const restored = runs.restore();
      const recovered = recover.execute(tasks);
      if (!recovered.ok) return Promise.resolve(recovered);
      const { resumed, abandoned } = recovered.value;
      runs.interruptExcept(resumed);
      if (!restored.ok) return Promise.resolve(restored);
      const said = `${String(resumed.length)} turno(s) retomado(s), ${String(abandoned.length)} encerrado(s)`;
      return Promise.resolve(ok(said));
    },
    stop: () => Promise.resolve(ok('')),
  };
}
