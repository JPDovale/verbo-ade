import type { Sandbox, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { PlanService } from './plan.service';
import type { ViewService } from './view.service';

/**
 * Um serviço do sandbox e a porta dele: o nome (o da receita, ou o serviço do compose e a porta do
 * container), a variável que diz a porta, a porta no host e se é a que diz que a aplicação subiu.
 */
export interface Service {
  readonly name: string;
  readonly variable: string;
  readonly port: number;
  readonly open: boolean;
}

/** Um sandbox como está agora, os serviços dele com as portas e o que a aplicação escreveu. */
export interface Look {
  readonly sandbox: Sandbox;
  readonly services: readonly Service[];
  readonly log: string;
}

/**
 * O sandbox de uma pasta (a cópia de uma tarefa, um sandbox), pelo caminho dela: como ele está agora,
 * cada serviço com a porta (pelo plano dele: as portas da receita com o nome que ela dá, e as que os
 * composes publicam, pelo serviço) e a saída da aplicação. `null` quando a pasta não é de sandbox
 * nenhum (ou os registros não se leem).
 */
export class LookService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly view: ViewService,
    private readonly plans: PlanService,
  ) {}

  execute(path: string): Look | null {
    const all = this.records.all();
    const record = all.ok ? all.value.find((candidate) => candidate.path === path) : undefined;
    if (record === undefined) return null;
    return {
      sandbox: this.view.execute(record),
      services: this.servicesOf(record),
      log: this.runs.log(record.id),
    };
  }

  /** Os nomes das portas do sandbox, pelo plano; sem plano, cada porta pela variável. */
  private servicesOf(record: SandboxRecord): Service[] {
    const plan = this.plans.execute(record);
    const names = new Map<string, string>();
    if (plan.ok && plan.value !== null) {
      for (const port of plan.value.recipe.ports) names.set(port.env, port.name ?? port.env);
      for (const composed of plan.value.composes)
        for (const port of composed.published)
          names.set(port.name, `${port.service} (porta ${String(port.target)} do container)`);
    }
    return Object.entries(record.ports).map(([variable, port]) => ({
      name: names.get(variable) ?? variable,
      variable,
      port,
      open: record.open === variable,
    }));
  }
}
