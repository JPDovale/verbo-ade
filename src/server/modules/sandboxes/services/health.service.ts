import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { PortsProvider } from '../../../shared/providers/ports/ports.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { PlanService } from './plan.service';

/**
 * Uma porta da aplicação que diz se o serviço dela está de pé: a variável, o nome (o da receita, ou a
 * variável), a porta do sandbox e o caminho do GET (`null`: basta aceitar conexão).
 */
export interface Check {
  readonly variable: string;
  readonly name: string;
  readonly port: number;
  readonly path: string | null;
}

/** Uma porta conferida agora: responde ou não. */
export interface Health extends Check {
  readonly healthy: boolean;
}

/**
 * A saúde da aplicação de um sandbox: quais portas dizem que ela está de pé (as com `health` na
 * receita e a que diz que ela subiu, de cada parte que sobe nele) e, conferidas agora, se respondem.
 * O que a conferência acha fica anotado no sandbox (a interface o mostra). Sem receita, nada a
 * conferir.
 */
export class HealthService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly plans: PlanService,
    private readonly ports: PortsProvider,
    private readonly runs: RunsRepository,
  ) {}

  /** Se a parte da aplicação nesta porta sobe: a do `run` (sem comando próprio) ou a marcada. */
  static rises(recipe: Recipe, record: SandboxRecord, env: string): boolean {
    const port = recipe.ports.find((one) => one.env === env);
    if (port?.run === undefined) return recipe.run !== undefined;
    return record.apps === undefined || record.apps.includes(env);
  }

  /**
   * As portas a conferir, na ordem da receita: as que sobem e têm `health`, e a que diz que a
   * aplicação subiu (a `open`, se a parte dela sobe; senão, a primeira marcada), que sem `health`
   * basta aceitar conexão.
   */
  static checksOf(recipe: Recipe, record: SandboxRecord): Check[] {
    const watched = HealthService.watchOf(recipe, record);
    return recipe.ports.flatMap((port) => {
      const number = record.ports[port.env];
      if (number === undefined || !HealthService.rises(recipe, record, port.env)) return [];
      if (port.health === undefined && port.env !== watched) return [];
      const path = port.health === undefined || port.health === 'tcp' ? null : port.health;
      return [{ variable: port.env, name: port.name ?? port.env, port: number, path }];
    });
  }

  /** Confere agora cada porta do sandbox e anota o que achou. */
  async execute(id: string): Promise<Result<Health[], AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const planned = this.plans.execute(record.value);
    if (!planned.ok) return planned;
    if (planned.value === null) return ok([]);
    const checks = HealthService.checksOf(planned.value.recipe, record.value);
    const probed = await Promise.all(
      checks.map(async (check) => {
        const answered = await this.ports.probe(check.port, check.path);
        const healthy = answered.ok && answered.value;
        this.runs.heal(id, check.variable, healthy);
        return { ...check, healthy };
      }),
    );
    return ok(probed);
  }

  /** A variável da porta que diz que a aplicação subiu (nenhuma, sem parte que suba). */
  private static watchOf(recipe: Recipe, record: SandboxRecord): string | undefined {
    if (record.open !== null && HealthService.rises(recipe, record, record.open))
      return record.open;
    return recipe.ports.find(
      (port) => port.run !== undefined && HealthService.rises(recipe, record, port.env),
    )?.env;
  }
}
