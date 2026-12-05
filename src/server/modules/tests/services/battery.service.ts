import { ok } from '../../../../shared/kernel/result';
import { sidecarOf } from '../../../../shared/kernel/sidecar';
import { COLORS } from '../../../../shared/kernel/terminal';
import type { Suite, SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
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
 * quando ela tem): cada resultado vai para a execução assim que sai. Uma bateria que já passou com a
 * mesma foto, a mesma base e a mesma definição não roda: o resultado vem do cache (e o de cada uma
 * que roda vai para ele: a que passou entra, a que falhou sai). Um pedido de cancelar é atendido
 * entre uma bateria e outra (as que faltam ficam puladas). No fim, os containers da vaga são
 * derrubados com os volumes: a próxima execução começa com banco e filas limpos.
 */
export class BatteryService {
  constructor(
    private readonly suite: SuiteService,
    private readonly queue: QueueRepository,
    private readonly containers: ContainersProvider,
    private readonly approvals?: ExposeService,
  ) {}

  async execute(run: TestRun, ready: Ready): Promise<Outcome> {
    const outcome = await this.each(run, ready);
    const downed = await this.containers.down(sidecarOf(ready.slot), ready.slot.path);
    return downed.ok || outcome.status !== 'passed'
      ? outcome
      : { status: 'error', error: downed.error.message };
  }

  private async each(run: TestRun, ready: Ready): Promise<Outcome> {
    const results: SuiteResult[] = [];
    // A base do código vai às baterias, para as que comparam a branch com ela. A saída é vista num
    // terminal: as ferramentas a colorem (as variáveis da receita e dos testes valem por cima).
    const base = run.base === null ? {} : { VERBO_BASE: run.base };
    // Sem aprovações, a primeira bateria sobe na hora (sem esperar o git).
    const approved = this.approvals ? await this.approvals.execute(run.project, run.branch) : {};
    const env = { ...COLORS, ...ready.env, ...base, ...approved };
    for (const id of run.suites) {
      const next = this.next(run, ready, id);
      // Só a bateria que roda tem espera: a pulada e a do cache entram na hora.
      const result =
        'status' in next ? ok(next) : await this.suite.execute(ready.slot, next, env, run.id);
      if (!result.ok) return { status: 'error', error: result.error.message };
      // Uma bateria parada por um cancelamento não diz nada sobre o código: não mexe no cache.
      if (!this.queue.cancelled(run.id)) this.queue.remember(run, ready.recipe, result.value);
      this.queue.record(run.id, result.value);
      results.push(result.value);
    }
    if (this.queue.cancelled(run.id)) return { status: 'cancelled' };
    return { status: results.every((result) => result.status === 'passed') ? 'passed' : 'failed' };
  }

  /**
   * O que fazer com uma bateria: o resultado sem rodá-la (pulada, porque a execução foi cancelada ou
   * ela saiu da receita; ou do cache, porque já passou com a mesma chave) ou a bateria a rodar.
   */
  private next(run: TestRun, ready: Ready, id: string): SuiteResult | Suite {
    const suite = ready.suites.find((item) => item.id === id);
    if (this.queue.cancelled(run.id) || suite === undefined)
      return { suite: id, status: 'skipped', code: null, seconds: 0, tail: '' };
    return this.queue.recall(run, ready.recipe, id) ?? suite;
  }
}
