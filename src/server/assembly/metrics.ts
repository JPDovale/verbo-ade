import { metricsEvents } from '../../shared/contracts/metrics.contract';
import { background, cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';
import { verboFolderOf } from '../../shared/kernel/place';
import { remoteKey } from '../../shared/kernel/remote';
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
import { PublishService } from '../modules/metrics/services/publish.service';
import { PullsService } from '../modules/metrics/services/pulls.service';
import { ReportService } from '../modules/metrics/services/report.service';
import { SettleService } from '../modules/metrics/services/settle.service';
import { SummaryService } from '../modules/metrics/services/summary.service';
import { StartService } from '../modules/metrics/services/start.service';
import { SyncService } from '../modules/metrics/services/sync.service';
import { SystemAdapter } from '../shared/providers/clock/adapters/system.adapter';
import { WatchedAdapter } from '../shared/providers/documents/adapters/watched.adapter';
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
  readonly publish: PublishService;
  readonly report: ReportService;
}

/** Publica as métricas do projeto no Git dele; uma falha fica no registro (a próxima tenta de novo). */
async function published(base: Base, publish: PublishService, project: string): Promise<void> {
  const done = await publish.execute(project);
  if (!done.ok) survival.note(base.log, 'metrics', done.error.message, 'warn');
}

/**
 * Os repositórios cujas métricas e PRs o servidor acompanha: os projetos abertos e, de cada um, as
 * pastas do contexto achadas nesta máquina (os chats delas publicam nelas).
 */
function repositories({ opened, manifests }: Pick<Projects, 'opened' | 'manifests'>): string[] {
  const all = opened.all();
  const projects = all.ok ? all.value : [];
  const clones = opened.clones();
  const known = clones.ok ? clones.value : {};
  const members = projects.flatMap((project) => {
    const manifest = manifests.read(project);
    const folders = manifest.ok ? (manifest.value?.folders ?? []) : [];
    return folders.flatMap(({ remote }) => known[remoteKey(remote)] ?? []);
  });
  return [...new Set([...projects, ...members])];
}

/** De quanto em quanto tempo os pull requests dos projetos abertos são conferidos (5 minutos). */
const METRICS_MS = 5 * 60_000;

/**
 * O acompanhamento das métricas: as execuções terminadas vão para o projeto, os PRs vinculados
 * entram nas tarefas deles e, de 5 em 5 minutos, os PRs dos projetos abertos (e das pastas do contexto deles) são observados de novo
 * e o que ficou sem commit (ou sem envio) nas métricas deles vai para o Git.
 */
function metricsJob(
  base: Base,
  measures: Metrics,
  projects: Pick<Projects, 'opened' | 'manifests'>,
): Job {
  const stop = new AbortController();
  async function watch(): Promise<void> {
    if (stop.signal.aborted) return;
    for (const done of [measures.runs.flush(), measures.settle.execute()])
      if (!done.ok) survival.note(base.log, 'metrics', done.error.message, 'warn');
    for (const project of repositories(projects)) {
      if (stop.signal.aborted) return;
      const known = measures.pulls.forProject(project);
      const refreshed = await measures.sync.execute(project, false, known);
      if (!refreshed.ok) survival.note(base.log, 'metrics', refreshed.error.message, 'warn');
      await published(base, measures.publish, project);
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
 * pull requests ligados às tarefas e a observação deles pelo code-host. Cada gravação no projeto vai,
 * logo depois, num commit na branch base e para o origin.
 */
export function metrics(
  base: Base,
  { host, accounts }: CodeHost,
  projects: Pick<Projects, 'opened' | 'branches' | 'manifests'>,
): Assembled<Metrics> {
  const { clock } = base;
  const crashed = survival.crashed(base.log, 'metrics');
  const publish = new PublishService(base.git, projects.branches, clock);
  const disk = new WatchedAdapter(base.disk, (path) => {
    const project = repositories(projects).find((opened) =>
      path.startsWith(`${verboFolderOf(opened)}/metrics/`),
    );
    if (project !== undefined) background(() => published(base, publish, project), crashed);
  });
  const runs = new RunsRepository(base.documents, disk, new SystemAdapter(16));
  const records = new RecordsRepository(disk);
  const pulls = new PullsRepository(base.documents);
  const begin = new BeginService(runs);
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
    publish,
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
