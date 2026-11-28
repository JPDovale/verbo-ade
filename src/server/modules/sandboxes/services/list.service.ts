import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { ViewService } from './view.service';

/** Os sandboxes desta máquina, de todos os projetos, com o estado de agora. */
export class ListService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly view: ViewService,
  ) {}

  execute(): Result<Sandbox[], AppError> {
    const all = this.records.all();
    if (!all.ok) return all;
    // As vagas da fila de testes não são sandboxes de ninguém.
    const own = all.value.filter((record) => record.kind !== 'slot');
    return ok(own.map((record) => this.view.execute(record)));
  }
}
