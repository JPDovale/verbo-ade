import type { Sandbox, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import { PlanService, type Containers, type Plan } from './plan.service';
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

/**
 * Um sandbox como está agora, os serviços dele com as portas, os serviços dos composes (os que sobem
 * e os desligados), o que a aplicação escreveu e, na fila do limite do projeto ou na do da máquina, o
 * lugar dele nela (1 é o próximo a subir; fora da fila, `null`).
 */
export interface Look {
  readonly sandbox: Sandbox;
  readonly services: readonly Service[];
  readonly containers: Containers;
  readonly log: string;
  readonly position: number | null;
}

/** Os nomes das portas do sandbox, pelo plano; sem plano, cada porta pela variável. */
function servicesOf(record: SandboxRecord, plan: Plan | null): Service[] {
  const names = new Map<string, string>();
  if (plan !== null) {
    for (const port of plan.recipe.ports) names.set(port.env, port.name ?? port.env);
    for (const composed of plan.composes)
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

/**
 * O sandbox de uma pasta (a cópia de uma tarefa, um sandbox), pelo caminho dela: como ele está agora,
 * cada serviço com a porta (pelo plano dele: as portas da receita com o nome que ela dá, e as que os
 * composes publicam, pelo serviço), os serviços dos composes (ligados e desligados pela escolha dele)
 * e a saída da aplicação. `null` quando a pasta não é de sandbox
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
    // Olhar o estado (o agente, pela ferramenta) conta como uso do sandbox.
    this.runs.touch(record.id);
    const planned = this.plans.execute(record);
    const plan = planned.ok ? planned.value : null;
    return {
      sandbox: this.view.execute(record),
      services: servicesOf(record, plan),
      containers: PlanService.containersOf(plan?.composes ?? [], record.services),
      log: this.runs.log(record.id),
      position: this.positionOf(record, all.ok ? all.value : []),
    };
  }

  /**
   * O lugar do sandbox na fila: na do projeto dele, só os do mesmo projeto contam; na do limite da
   * máquina (o projeto tem vaga, e só ela o barra), todos os que esperam. Fora dela, nada.
   */
  private positionOf(record: SandboxRecord, all: readonly SandboxRecord[]): number | null {
    const machine = this.runs.reason(record.id) === 'machine';
    const line = new Set(
      all.filter((other) => machine || other.project === record.project).map((other) => other.id),
    );
    const index = this.runs
      .waiting()
      .filter((id) => line.has(id))
      .indexOf(record.id);
    return index === -1 ? null : index + 1;
  }
}
