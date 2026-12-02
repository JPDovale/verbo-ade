import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { ViewService } from './view.service';

/** Os sandboxes desta máquina e o limite de cada projeto que tem um (a raiz → quantos no ar). */
export interface Listed {
  readonly sandboxes: Sandbox[];
  readonly limits: Record<string, number>;
}

/** Os sandboxes desta máquina, de todos os projetos, com o estado de agora, e os limites. */
export class ListService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly view: ViewService,
  ) {}

  execute(): Result<Listed, AppError> {
    const all = this.records.all();
    if (!all.ok) return all;
    const limits = this.records.limits();
    if (!limits.ok) return limits;
    // As vagas da fila de testes não são sandboxes de ninguém.
    const own = all.value.filter((record) => record.kind !== 'slot');
    return ok({
      sandboxes: own.map((record) => this.view.execute(record)),
      limits: { ...limits.value },
    });
  }
}
