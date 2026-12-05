import type { Job } from '../../shared/kernel/job';
import type { Handler } from '../../shared/kernel/handler';
import { ok } from '../../shared/kernel/result';
import { AbandonHandler } from '../modules/chats/handlers/abandon.handler';
import { ArchiveHandler } from '../modules/chats/handlers/archive.handler';
import { ConcludeHandler } from '../modules/chats/handlers/conclude.handler';
import { SpecHandler } from '../modules/chats/handlers/spec.handler';
import { StatusesHandler } from '../modules/chats/handlers/statuses.handler';
import { StatusesService } from '../modules/chats/services/statuses.service';
import type { SpecsRepository } from '../modules/chats/repositories/specs.repository';
import type { TranscriptsRepository } from '../modules/chats/repositories/transcripts.repository';
import type { TurnsRepository } from '../modules/chats/repositories/turns.repository';
import { AbandonService } from '../modules/chats/services/abandon.service';
import { ArchiveService } from '../modules/chats/services/archive.service';
import { ConcludeService } from '../modules/chats/services/conclude.service';
import { DossierService } from '../modules/chats/services/dossier.service';
import { ReadService } from '../modules/chats/services/read.service';
import { SpecService } from '../modules/chats/services/spec.service';
import { SpecifyService } from '../modules/chats/services/specify.service';
import type { RecoverService } from '../modules/chats/services/recover.service';
import type { RecordService } from '../modules/chats/services/record.service';
import { SpotService } from '../modules/chats/services/spot.service';
import { SweepService } from '../modules/chats/services/sweep.service';
import { LinkService } from '../modules/metrics/services/link.service';
import type { TaskService } from '../modules/chats/services/task.service';
import type { PullsRepository } from '../modules/metrics/repositories/pulls.repository';
import type { RecordsRepository } from '../modules/metrics/repositories/records.repository';
import type { RunsRepository } from '../modules/metrics/repositories/runs.repository';
import { PullsService } from '../modules/metrics/services/pulls.service';
import type { ClockProvider } from '../shared/providers/clock/clock.provider';

/**
 * O que guardar e encerrar os chats precisa: o histórico, os turnos, os PRs ligados, as execuções
 * das métricas (a tarefa de iteração) e a hora.
 */
interface Shelf {
  readonly transcripts: TranscriptsRepository;
  readonly turns: TurnsRepository;
  readonly clock: ClockProvider;
  readonly pulls: PullsRepository;
  readonly metrics: RecordsRepository;
  readonly runs: RunsRepository;
  readonly specs: SpecsRepository;
}

/**
 * Arquivar, abandonar e concluir os chats: arquivar e abandonar são só a vista e a marca da tarefa,
 * sem mexer nas métricas (o PR aberto da tarefa, lido delas, impede o arquivamento); concluir a
 * tarefa de iteração encerra a tarefa dela nas métricas.
 */
export function shelfHandlers({
  transcripts,
  turns,
  clock,
  pulls,
  metrics,
  runs,
  specs,
}: Shelf): Handler[] {
  return [
    new ArchiveHandler(
      new ArchiveService(transcripts, turns, new PullsService(pulls, metrics), clock),
    ),
    new AbandonHandler(new AbandonService(transcripts, turns, clock)),
    new ConcludeHandler(new ConcludeService(transcripts, turns, runs, clock)),
    new SpecHandler(new SpecService(transcripts, specs)),
    new StatusesHandler(new StatusesService(transcripts, turns, new PullsService(pulls, metrics))),
  ];
}

/**
 * O dossiê da execução na bancada dos chats: a leitura das outras conversas do projeto e a spec da
 * tarefa (a `write_spec`, gravada na pasta do chat raiz da execução, e a spec no pull request).
 */
export function dossier(
  transcripts: TranscriptsRepository,
  specs: SpecsRepository,
  clock: ClockProvider,
): DossierService {
  const spec = new SpecService(transcripts, specs);
  return new DossierService(
    new ReadService(transcripts),
    new SpecifyService(transcripts, specs, spec, clock),
    spec,
  );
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

/**
 * Os PRs que os agentes abrem por um comando do shell (o `gh pr create`, fora da ferramenta do app):
 * o histórico que os acompanha em cada turno, ligando-os ao chat e à tarefa dele nas métricas, e, ao
 * subir (antes de as execuções interrompidas voltarem), a varredura dos históricos atrás dos que ainda
 * não contam (os de antes do acompanhamento), que entra nos trabalhos do servidor.
 */
export function spotting(
  record: RecordService,
  transcripts: TranscriptsRepository,
  { pulls, runs, metrics, jobs }: Pick<Shelf, 'pulls' | 'runs' | 'metrics'> & { jobs: Job[] },
): SpotService {
  const links = new LinkService(pulls, runs, metrics);
  const sweep = new SweepService(transcripts, links);
  jobs.push({
    name: 'pull requests',
    start: () => {
      const swept = sweep.execute();
      if (!swept.ok) return Promise.resolve(swept);
      return Promise.resolve(ok(`${String(swept.value)} aberto(s) por comando nos chats`));
    },
    stop: () => Promise.resolve(ok('')),
  });
  return new SpotService(record, transcripts, links);
}
