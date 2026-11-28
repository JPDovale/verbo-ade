import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { CheckoutService, Creation } from './checkout.service';
import type { StartService } from './start.service';
import type { ViewService } from './view.service';

/**
 * Cria um sandbox: a cópia limpa (a worktree) e o registro dele. Com a receita do projeto, ele já
 * sobe; sem ela, fica criado e parado, esperando a receita; com uma receita que não vale (ou sem
 * porta livre), fica criado e caído, com o motivo.
 */
export class CreateService {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly records: RecordsRepository,
    private readonly start: StartService,
    private readonly view: ViewService,
  ) {}

  async execute(creation: Creation): Promise<Result<Sandbox, AppError>> {
    const copy = this.checkout.execute(creation);
    if (!copy.ok) return copy;
    const record = this.records.put(copy.value);
    if (!record.ok) return record;
    // A cópia já existe: sem subir (sem receita, ou uma receita com erro), o sandbox fica criado, e
    // o estado diz por quê.
    const started = await this.start.execute(record.value.id);
    return started.ok ? started : ok(this.view.execute(record.value));
  }
}
