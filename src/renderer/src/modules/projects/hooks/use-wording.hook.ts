import type { SandboxStatus, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import type { HumanInteractions, PullDetails } from '../../../../../shared/schemas/metrics.schema';
import { enCatalog, type MetricsWording, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useFormats, type Formats } from '../../language/hooks/use-formats.hook';
import { useText, type Texts } from '../../language/hooks/use-text.hook';
import type { Queue } from './use-queue.hook';

/** Uma bateria de uma execução. */
type Suite = TestRun['results'][number];

/** As métricas, com as interações e os checks ainda por contar. */
interface Metrics extends Omit<
  MetricsWording,
  'messageCount' | 'answerCount' | 'interactionsDetail' | 'details'
> {
  readonly interactionsDetail: (interactions: HumanInteractions) => string;
  readonly details: Omit<
    MetricsWording['details'],
    'passedChecks' | 'failedChecks' | 'pendingChecks'
  > & {
    readonly checksDetail: (checks: PullDetails['checks']) => string;
  };
}

/**
 * Os textos dos projetos: a lista deles na barra lateral, como cada agente roda para a pessoa, a
 * branch base, os sandboxes e os testes, com os números e as execuções ainda por escrever.
 */
export interface Wording extends Omit<
  Catalog,
  | 'usage'
  | 'cpuShare'
  | 'memoryShare'
  | 'upCount'
  | 'sandboxCounts'
  | 'statuses'
  | 'openPort'
  | 'openServicePort'
  | 'localhost'
  | 'contextUsed'
  | 'metrics'
  | 'testsDetail'
  | 'moreRuns'
  | 'detachedRun'
  | 'ahead'
  | 'slot'
  | 'suiteLine'
  | 'reusedFrom'
  | 'suiteStatuses'
  | 'askedByAgent'
  | 'askedByChat'
  | 'queue'
> {
  /**
   * O quanto um sandbox gasta agora, para quem não vê as barras: a CPU (em % da máquina) e a memória
   * (em bytes, da total da máquina).
   */
  readonly usage: (cpu: number, memory: number, total: number) => string;
  /** A CPU gasta, em % da máquina inteira (todos os núcleos). */
  readonly cpuShare: (cpu: number) => string;
  /** A memória gasta e a da máquina. */
  readonly memoryShare: (memory: number, total: number) => string;
  /** Quantos sandboxes do projeto estão no ar. */
  readonly upCount: (up: number) => string;
  /** Os sandboxes de um projeto numa linha: quantos estão no ar e quantos sobem, esperam ou param. */
  readonly sandboxesLine: (up: number, moving: number) => string;
  readonly status: (status: SandboxStatus) => string;
  /** O nome de uma porta: o serviço e a porta do container, nas de um compose; senão, a variável. */
  readonly portName: (variable: string) => string;
  readonly openPort: (port: number) => string;
  /** Abrir a porta de um serviço dos composes, com a porta dele dentro do container. */
  readonly openServicePort: (port: number, target: string) => string;
  /** O endereço de uma porta nesta máquina. */
  readonly localhost: (port: number) => string;
  /** Quanto da janela está em uso: os tokens (já formatados), a janela e a porcentagem. */
  readonly contextUsed: (used: string, limit?: string, share?: number) => string;
  readonly metrics: Metrics;
  readonly testsDetail: (parallel: number) => string;
  readonly moreRuns: (shown: number, total: number) => string;
  readonly runStatus: (status: TestRun['status']) => string;
  readonly runLine: (run: TestRun) => string;
  /** O código de uma execução: a branch (ou que estava solta) e o commit, curto. */
  readonly codeLine: (run: TestRun) => string;
  /** Só o estado da execução (com quantas estão na frente, na fila), sem a vaga. */
  readonly runState: (run: TestRun) => string;
  readonly suiteLine: (result: Suite) => string;
  /** Quanto uma bateria levou (a pulada diz que foi pulada; a do cache, de onde veio). */
  readonly took: (result: Suite) => string;
  readonly suiteStatus: (status: Suite['status']) => string;
  readonly waiting: string;
  /** Quem pediu a execução: o agente (quando se sabe) e a conversa dele. */
  readonly askedBy: (agent: string | undefined, chat: string) => string;
  /** A fila de testes de um projeto numa linha: quantas rodam, quantas esperam, as baterias que faltam e as falhas. */
  readonly queueLine: (queue: Queue) => string;
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** O nome de uma porta, igual nos dois idiomas: `postgres · 5432`, ou a variável. */
function portName(variable: string): string {
  const compose = /^COMPOSE_(.+?)_(\d+)(?:_\d+)?$/.exec(variable);
  const [, service, target] = compose ?? [];
  if (service === undefined || target === undefined) return variable;
  return `${service.toLowerCase().replaceAll('_', '-')} · ${target}`;
}

/** As partes de uma linha que têm algo: as de contagem zero ficam de fora (`2 no ar · 1 mudando`). */
function counts(parts: readonly (readonly [number, string])[]): string {
  return parts.flatMap(([count, part]) => (count === 0 ? [] : [part])).join(' · ');
}

/** As métricas, com as interações e os checks contados. */
function metricsOf(metrics: MetricsWording, { number }: Formats): Metrics {
  const { passedChecks, failedChecks, pendingChecks, ...details } = metrics.details;
  return {
    ...metrics,
    interactionsDetail: ({ messages, answers }) =>
      metrics.interactionsDetail(
        number(messages + answers),
        metrics.messageCount(messages, number(messages)),
        metrics.answerCount(answers, number(answers)),
      ),
    details: {
      ...details,
      checksDetail: ({ passed, failed, pending }) =>
        [
          passedChecks(passed, number(passed)),
          failed > 0 ? failedChecks(failed, number(failed)) : '',
          pending > 0 ? pendingChecks(pending, number(pending)) : '',
        ]
          .filter(Boolean)
          .join(' · '),
    },
  };
}

/** As execuções de testes e as baterias delas, escritas com as partes do catálogo. */
function runsOf(catalog: Catalog, { states }: Texts, { number, elapsed }: Formats) {
  const suiteStatus = (status: Suite['status']): string =>
    status === 'passed' || status === 'failed' ? states[status] : catalog.suiteStatuses[status];
  const spent = (result: Suite): string =>
    elapsed(result.seconds) +
    (result.reused === undefined ? '' : ` · ${catalog.reusedFrom(result.reused)}`);
  const runState = (run: TestRun): string =>
    states[run.status] + (run.status === 'queued' ? ` ${catalog.ahead(number(run.ahead))}` : '');
  return {
    runStatus: (status: TestRun['status']) => states[status],
    runState,
    codeLine: (run: TestRun) => `${run.branch ?? catalog.detachedRun} · ${run.commit.slice(0, 7)}`,
    runLine: (run: TestRun) =>
      `${run.branch ?? catalog.detachedRun} · ${runState(run)}${run.slot === null ? '' : ` · ${catalog.slot(String(run.slot))}`}`,
    suiteStatus,
    suiteLine: (result: Suite) =>
      catalog.suiteLine(result.suite, suiteStatus(result.status), spent(result)),
    took: (result: Suite) =>
      result.status === 'skipped' ? catalog.suiteStatuses.skipped : spent(result),
    queueLine: ({ running, queued, suites }: Queue) =>
      counts([
        [running.length, catalog.queue.running(number(running.length))],
        [queued.length, catalog.queue.queued(number(queued.length))],
        [suites.pending, catalog.queue.left(suites.pending, number(suites.pending))],
        [suites.failed, catalog.queue.failures(suites.failed, number(suites.failed))],
      ]),
  };
}

/** Os textos dos projetos, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  const text = useText();
  const formats = useFormats();
  const { number, share, memory } = formats;
  const catalog = CATALOGS[text.locale];
  return {
    ...catalog,
    ...runsOf(catalog, text, formats),
    usage: (cpu, used, total) => catalog.usage(share(cpu), memory(used), memory(total)),
    cpuShare: (cpu) => catalog.cpuShare(share(cpu)),
    memoryShare: (used, total) => catalog.memoryShare(memory(used), memory(total)),
    upCount: (up) => catalog.upCount(number(up)),
    sandboxesLine: (up, moving) =>
      counts([
        [up, catalog.sandboxCounts.up(number(up))],
        [moving, catalog.sandboxCounts.moving(number(moving))],
      ]),
    status: (status) => catalog.statuses[status],
    portName,
    openPort: (port) => catalog.openPort(String(port)),
    openServicePort: (port, target) => catalog.openServicePort(String(port), target),
    localhost: (port) => catalog.localhost(String(port)),
    contextUsed: (used, limit, percent) =>
      limit === undefined ? used : catalog.contextUsed(used, limit, String(percent)),
    metrics: metricsOf(catalog.metrics, formats),
    testsDetail: (parallel) => catalog.testsDetail(number(parallel)),
    moreRuns: (shown, total) => catalog.moreRuns(number(shown), number(total)),
    waiting: text.states.waiting,
    askedBy: (agent, chat) =>
      agent === undefined ? catalog.askedByChat(chat) : catalog.askedByAgent(agent, chat),
  };
}
