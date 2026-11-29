import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { IconPackFile } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** Os pacotes de ícones que o usuário pôs em `icons/`. */
export class PacksService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(): Result<{ packs: IconPackFile[] }, AppError> {
    const packs = this.layout.packs();
    return packs.ok ? ok({ packs: [...packs.value] }) : packs;
  }
}
