import { sidecarOf } from '../../../../shared/kernel/sidecar';
import { COLORS } from '../../../../shared/kernel/terminal';
import type { SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { QueueRepository } from '../repositories/queue.repository';
import type { Ready } from './provision.service';
import type { ExposePort } from '../../approvals/public.port';
import type { StepService } from './step.service';

/** Como uma execução terminou: o estado e, num erro, o motivo. */
export interface Outcome {
  readonly status: 'passed' | 'failed' | 'cancelled' | 'error';
  readonly error?: string;
}

/**
 * Roda as baterias pedidas, uma depois da outra, na vaga pronta (com a base do código em
 * `VERBO_BASE`, quando a execução tem uma, os caminhos em `VERBO_PATHS`, quando ela os tem, e as
 * aprovações da pessoa na branch em `VERBO_APPROVALS`, quando ela tem): cada resultado vai para a
 * execução assim que sai. Uma bateria que já passou com a mesma foto, a mesma base e a mesma
 * definição não roda: o resultado vem do cache (e o de cada uma que roda vai para ele: a que passou
 * entra, a que falhou sai). Um pedido de cancelar é atendido
 * entre uma bateria e outra (as que faltam ficam puladas). No fim, os containers da vaga são
 * derrubados com os volumes: a próxima execução começa com banco e filas limpos.
 */
export class BatteryService {
  constructor(
    private readonly step: StepService,
    private readonly queue: QueueRepository,
    private readonly containers: ContainersProvider,
    private readonly approvals?: ExposePort,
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
    // Os caminhos pedidos, um por linha, só numa execução limitada a eles.
    const paths = run.paths === undefined ? {} : { VERBO_PATHS: run.paths.join('\n') };
    // Sem aprovações, a primeira bateria sobe na hora (sem esperar o git).
    const approved = this.approvals ? await this.approvals.execute(run.project, run.branch) : {};
    const env = { ...COLORS, ...ready.env, ...base, ...paths, ...approved };
    for (const id of run.suites) {
      // Só a bateria que roda tem espera: a pulada e a do cache entram na hora.
      const stepped = this.step.execute(run, ready, id, env);
      const result = stepped instanceof Promise ? await stepped : stepped;
      if (!result.ok) return { status: 'error', error: result.error.message };
      results.push(result.value);
    }
    if (this.queue.cancelled(run.id)) return { status: 'cancelled' };
    return { status: results.every((result) => result.status === 'passed') ? 'passed' : 'failed' };
  }
}
