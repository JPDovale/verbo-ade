import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { Owner, RegisterService } from './register.service';
import type { GatherService } from './gather.service';
import type { ViewService } from './view.service';

/**
 * Sobe a aplicação na pasta de quem chamou (a raiz do projeto, a worktree de um agente), num sandbox
 * dela: o que ela já tem, ou um novo, sem cópia nem branch. Com a receita do projeto, ele já sobe; sem
 * ela, fica registrado e parado, esperando a receita; com uma receita que não vale (ou sem porta
 * livre), fica registrado e caído, com o motivo. `owner`: o chat que deu o caminho de outra pasta.
 */
export class CreateService {
  constructor(
    private readonly register: RegisterService,
    private readonly start: GatherService,
    private readonly view: ViewService,
  ) {}

  async execute(folder: string, owner?: Owner): Promise<Result<Sandbox, AppError>> {
    const record = await this.register.execute(folder, owner);
    if (!record.ok) return record;
    const started = await this.start.execute(record.value.id);
    return started.ok ? started : ok(this.view.execute(record.value));
  }
}
