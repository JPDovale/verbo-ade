import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { RequestService } from './request.service';
import type { Round, RoundService, Scripted } from './round.service';
import type { WaitService } from './wait.service';

/** O pedido: a pasta, as baterias, quem pede e, de uma rodada de evals, os scripts que já rodaram. */
interface Check {
  readonly source: string;
  readonly suites: readonly string[];
  readonly requester: string;
  readonly agent?: string;
  readonly scripts?: readonly Scripted[];
  /** A branch base do código, que a execução dos scripts leva (sem ela, nenhuma). */
  readonly base?: string | null;
}

/** A rodada a gravar, do pedido. */
function roundOf(check: Check): Omit<Round, 'into'> {
  return {
    source: check.source,
    requester: check.requester,
    agent: check.agent,
    base: check.base ?? null,
    scripts: check.scripts ?? [],
  };
}

/**
 * Testa umas baterias do código de uma pasta e espera o resultado: põe o pedido na fila do projeto
 * (a foto da pasta como está, numa vaga isolada) e espera a execução terminar. Com os scripts de uma
 * rodada de evals (que rodaram fora da fila), grava também eles na execução, antes das baterias; só
 * com scripts, a execução é deles, já terminada.
 */
export class CheckService {
  constructor(
    private readonly request: RequestService,
    private readonly wait: WaitService,
    /** Grava os scripts das rodadas (sem ele, eles não entram na fila). */
    private readonly rounds?: RoundService,
  ) {}

  async execute(check: Check): Promise<Result<TestRun, AppError>> {
    const scripts = check.scripts ?? [];
    const round = roundOf(check);
    if (check.suites.length === 0) {
      if (this.rounds === undefined || scripts.length === 0)
        return fail({ code: 'no-suites', message: 'Nada a testar.' });
      return await this.rounds.execute(round);
    }
    const queued = await this.request.execute({
      source: check.source,
      suites: [...check.suites],
      requester: check.requester,
      agent: check.agent,
    });
    if (!queued.ok) return queued;
    const run = await this.wait.execute(queued.value.id, true);
    if (!run.ok || this.rounds === undefined || scripts.length === 0) return run;
    return await this.rounds.execute({ ...round, into: run.value.id });
  }
}
