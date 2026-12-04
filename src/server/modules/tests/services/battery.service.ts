import { sidecarOf } from '../../../../shared/kernel/sidecar';
import { COLORS } from '../../../../shared/kernel/terminal';
import type { SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { DockerProvider } from '../../../shared/providers/docker/docker.provider';
import type { ExposeService } from '../../approvals/services/expose.service';
import type { QueueRepository } from '../repositories/queue.repository';
import type { Ready } from './provision.service';
import type { SuiteService } from './suite.service';

/** Como uma execução terminou: o estado e, num erro, o motivo. */
export interface Outcome {
  readonly status: 'passed' | 'failed' | 'cancelled' | 'error';
  readonly error?: string;
}

/**
 * Roda as baterias pedidas, uma depois da outra, na vaga pronta (com a base do código em
 * `VERBO_BASE`, quando a execução tem uma, e as aprovações da pessoa na branch em `VERBO_APPROVALS`,
 * quando ela tem): cada resultado vai para a execução assim que sai. Um pedido de cancelar é atendido entre uma bateria e outra (as que
 * faltam ficam puladas). No fim, os containers da vaga são derrubados com os volumes: a próxima
 * execução começa com banco e filas limpos.
 */
export class BatteryService {
  constructor(
    private readonly suite: SuiteService,
    private readonly queue: QueueRepository,
    private readonly docker: DockerProvider,
    private readonly approvals?: ExposeService,
  ) {}

  async execute(run: TestRun, ready: Ready): Promise<Outcome> {
    const outcome = await this.each(run, ready);
    const downed = await this.docker.down(sidecarOf(ready.slot), ready.slot.path);
    return downed.ok || outcome.status !== 'passed'
      ? outcome
      : { status: 'error', error: downed.error.message };
  }

  private async each(run: TestRun, ready: Ready): Promise<Outcome> {
    const results: SuiteResult[] = [];
    // A base do código vai às baterias, para as que comparam a branch com ela. A saída é vista num
    // terminal: as ferramentas a colorem (as variáveis da receita e dos testes valem por cima).
    const base = run.base === null ? {} : { VERBO_BASE: run.base };
    const approved = this.approvals?.execute(run.project, run.branch) ?? {};
    const env = { ...COLORS, ...ready.env, ...base, ...approved };
    for (const id of run.suites) {
      const suite = ready.suites.find((item) => item.id === id);
      if (this.queue.cancelled(run.id) || suite === undefined) {
        const skipped = { suite: id, status: 'skipped', code: null, seconds: 0, tail: '' } as const;
        this.queue.record(run.id, skipped);
        results.push(skipped);
        continue;
      }
      const result = await this.suite.execute(ready.slot, suite, env);
      if (!result.ok) return { status: 'error', error: result.error.message };
      this.queue.record(run.id, result.value);
      results.push(result.value);
    }
    if (this.queue.cancelled(run.id)) return { status: 'cancelled' };
    return { status: results.every((result) => result.status === 'passed') ? 'passed' : 'failed' };
  }
}
