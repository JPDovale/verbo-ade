import { metricsEvents } from '../../shared/contracts/metrics.contract';
import { cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';
import { ok } from '../../shared/kernel/result';
import { PullHandler } from '../modules/metrics/handlers/pull.handler';
import { PullsHandler } from '../modules/metrics/handlers/pulls.handler';
import { ReportHandler } from '../modules/metrics/handlers/report.handler';
import { SummaryHandler } from '../modules/metrics/handlers/summary.handler';
import type { ExecutionsPort } from '../modules/metrics/public.port';
import { PullsRepository } from '../modules/metrics/repositories/pulls.repository';
import { RecordsRepository } from '../modules/metrics/repositories/records.repository';
import { RunsRepository } from '../modules/metrics/repositories/runs.repository';
import { AttributeService } from '../modules/metrics/services/attribute.service';
import { BeginService } from '../modules/metrics/services/begin.service';
import { DetailsService } from '../modules/metrics/services/details.service';
import { IterateService } from '../modules/metrics/services/iterate.service';
import { IteratingService } from '../modules/metrics/services/iterating.service';
import { LinkService } from '../modules/metrics/services/link.service';
import { PullsService } from '../modules/metrics/services/pulls.service';
import { ReportService } from '../modules/metrics/services/report.service';
import { SettleService } from '../modules/metrics/services/settle.service';
import { SummaryService } from '../modules/metrics/services/summary.service';
import { StartService } from '../modules/metrics/services/start.service';
import { SyncService } from '../modules/metrics/services/sync.service';
import { SystemAdapter } from '../shared/providers/clock/adapters/system.adapter';
import type { Assembled, Base } from './base';
import type { CodeHost } from './code-host';
import type { Projects } from './projects';
import * as survival from './survival';

/**
 * O que as métricas expõem: as execuções que os chats acompanham, a ligação dos pull requests às
 * tarefas, os PRs ligados, e o acerto, a observação e o relatório que o CLI `metrics` usa.
 */
export interface Metrics {
  readonly executions: ExecutionsPort;
  readonly runs: RunsRepository;
  readonly link: LinkService;
  readonly linked: PullsService;
  readonly pulls: PullsRepository;
  readonly settle: SettleService;
  readonly sync: SyncService;
  readonly report: ReportService;
}

/** De quanto em quanto tempo os pull requests dos projetos abertos são conferidos (5 minutos). */
const METRICS_MS = 5 * 60_000;

/**
 * O acompanhamento das métricas: as execuções terminadas vão para o projeto, os PRs vinculados
 * entram nas tarefas deles e, de 5 em 5 minutos, os PRs dos projetos abertos são observados de novo.
 */
function metricsJob(base: Base, measures: Metrics, { opened }: Pick<Projects, 'opened'>): Job {
  const stop = new AbortController();
  async function watch(): Promise<void> {
    if (stop.signal.aborted) return;
    for (const done of [measures.runs.flush(), measures.settle.execute()])
      if (!done.ok) survival.note(base.log, 'metrics', done.error.message, 'warn');
    const all = opened.all();
    for (const project of all.ok ? all.value : []) {
      if (stop.signal.aborted) return;
      const known = measures.pulls.forProject(project);
      const refreshed = await measures.sync.execute(project, false, known);
      if (!refreshed.ok) survival.note(base.log, 'metrics', refreshed.error.message, 'warn');
    }
    base.transport.publish(metricsEvents.changed, {});
    await base.clock.sleep(METRICS_MS);
  }
  return {
    name: 'metrics',
    start: () => {
      cycle({
        step: watch,
        rest: () => base.clock.sleep(METRICS_MS),
        stop: stop.signal,
        failed: survival.crashed(base.log, 'metrics'),
      });
      return Promise.resolve(ok('acompanhando os pull requests dos projetos abertos'));
    },
    stop: () => {
      stop.abort();
      return Promise.resolve(ok(''));
    },
  };
}

/**
 * As métricas: as execuções dos agentes (gravadas na pasta privada e, terminadas, no projeto), os
 * pull requests ligados às tarefas e a observação deles pelo code-host.
 */
export function metrics(
  base: Base,
  { host, accounts }: CodeHost,
  projects: Pick<Projects, 'opened'>,
): Assembled<Metrics> {
  const { clock } = base;
  const runs = new RunsRepository(base.documents, base.disk, new SystemAdapter(16));
  const records = new RecordsRepository(base.disk);
  const pulls = new PullsRepository(base.documents);
  const begin = new BeginService(runs, clock);
  const exported: Metrics = {
    executions: {
      runs,
      start: new StartService(begin, runs, clock),
      iterate: new IterateService(begin, runs, clock),
      iterating: new IteratingService(runs),
    },
    runs,
    link: new LinkService(pulls, runs, records, new AttributeService(runs)),
    linked: new PullsService(pulls, records),
    pulls,
    settle: new SettleService(pulls, runs, records),
    sync: new SyncService(records, host, accounts, clock),
    report: new ReportService(records),
  };
  return {
    handlers: [
      new ReportHandler(exported.report),
      new SummaryHandler(new SummaryService(exported.report, clock)),
      new PullsHandler(exported.linked),
      new PullHandler(new DetailsService(host, accounts, clock)),
    ],
    jobs: [metricsJob(base, exported, projects)],
    exports: exported,
  };
}
