import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Owner, RegisterService } from './register.service';
import type { Chosen, SelectService } from './select.service';

/**
 * Grava quais serviços dos composes da receita sobem no sandbox de uma pasta (o que ela já tem, ou um
 * novo): os escolhidos (e, ao subir, os de que eles dependem), ou todos de novo (`null`). Um nome que
 * nenhum compose da receita tem é recusado, com os que existem.
 */
export class ChooseService {
  constructor(
    private readonly register: RegisterService,
    private readonly select: SelectService,
  ) {}

  async execute(
    folder: string,
    services: readonly string[] | null,
    owner?: Owner,
  ): Promise<Result<Chosen, AppError>> {
    const record = await this.register.execute(folder, owner);
    if (!record.ok) return record;
    return this.select.execute(record.value.id, services);
  }
}
