import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { QueueRepository } from '../repositories/queue.repository';

/** Um script de eval que já rodou: como terminou, o que escreveu e quanto levou. */
export interface Scripted {
  readonly name: string;
  /** O script (`evals/lint.sh`), na linha que abre a saída dele. */
  readonly command: string;
  readonly passed: boolean;
  readonly code: number | null;
  /** Passou do tempo e foi parado. */
  readonly expired: boolean;
  readonly output: string;
}

/** Uma rodada de evals a gravar: de onde, quem pediu, os scripts e a execução das baterias (se houve). */
export interface Round {
  readonly source: string;
  readonly requester: string;
  /** O agente da rodada (o slug), quando é o chat de um. */
  readonly agent?: string | undefined;
  readonly base: string | null;
  readonly scripts: readonly Scripted[];
  /** A execução em que as baterias da rodada rodaram: os scripts entram nela. */
  readonly into?: string | undefined;
}

/** O resultado de um script como o de uma bateria. */
function resultOf(script: Scripted): SuiteResult {
  const missed = script.expired ? 'timeout' : 'failed';
  const status = script.passed ? 'passed' : missed;
  return {
    suite: script.name,
    status,
    code: script.code,
    // Quanto cada script levou não é medido (eles rodam fora da fila).
    seconds: 0,
    tail: script.output,
  };
}

/** A saída de um script como a de uma bateria no log: a linha que o abre, o que escreveu e o fim. */
function logOf(script: Scripted): string {
  const output =
    script.output === '' || script.output.endsWith('\n') ? script.output : `${script.output}\n`;
  const end = script.expired ? 'passou do limite' : `código ${String(script.code)}`;
  return `▸ ${script.name}: ${script.command}\n${output}▸ ${script.name}: ${end}\n`;
}

/**
 * Grava uma rodada dos evals de um agente como uma execução da fila de testes do projeto, para ela
 * abrir na página de execuções como as outras: os scripts (que rodam na pasta do agente, fora da
 * fila) entram como baterias, com a saída deles no log. Se as baterias da rodada rodaram numa
 * execução, os scripts entram nela, antes delas; senão, uma execução nova, já terminada, com a foto
 * do código da pasta.
 */
export class RoundService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly git: GitProvider,
    private readonly clock: ClockProvider,
  ) {}

  async execute(round: Round): Promise<Result<TestRun, AppError>> {
    const names = round.scripts.map((script) => script.name);
    const results = round.scripts.map((script) => resultOf(script));
    const log = round.scripts.map((script) => logOf(script)).join('');
    if (round.into !== undefined) return this.join(round.into, names, results, log);
    const project = await this.git.main(round.source);
    if (!project.ok) return project;
    const token = this.clock.token();
    if (!token.ok) return token;
    const finished = this.clock.now();
    if (!finished.ok) return finished;
    const id = `t-${token.value.slice(0, 8)}`;
    const snapshot = await this.git.snapshot(round.source, `tests/${id}`);
    if (!snapshot.ok) return snapshot;
    const run: TestRun = {
      id,
      project: project.value,
      source: round.source,
      branch: snapshot.value.branch,
      commit: snapshot.value.commit,
      tree: snapshot.value.tree,
      base: round.base,
      suites: names,
      requester: round.requester,
      ...(round.agent === undefined ? {} : { agent: round.agent }),
      status: round.scripts.every((script) => script.passed) ? 'passed' : 'failed',
      slot: null,
      ahead: 0,
      created: finished.value,
      started: finished.value,
      finished: finished.value,
      results,
      error: null,
    };
    const added = this.queue.add(run);
    if (!added.ok) return added;
    this.queue.keep(id, log);
    return added;
  }

  /** Os scripts entram na execução das baterias, antes delas, e a saída deles no começo do log. */
  private join(
    id: string,
    names: readonly string[],
    results: readonly SuiteResult[],
    log: string,
  ): Result<TestRun, AppError> {
    const run = this.queue.get(id);
    if (run === undefined)
      return fail({ code: 'not-found', message: `A execução ${id} não está na fila.` });
    const joined = this.queue.update(id, {
      suites: [...names, ...run.suites],
      results: [...results, ...run.results],
    });
    this.queue.keep(id, `${log}${this.queue.log(id)}`, `${log}${this.queue.log(id, true)}`);
    return ok(joined ?? run);
  }
}
