import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RetireService } from './retire.service';

/**
 * Apaga um sandbox a pedido da pessoa junto com os que o acompanham (as pastas do contexto no mesmo
 * lugar): os companheiros antes, cada um com a mesma conferência de nada se perder. Um que não pode
 * sair para tudo ali: o sandbox pedido fica, com os companheiros que ainda não saíram.
 */
export class DisbandService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly retire: RetireService,
  ) {}

  async execute(id: string): Promise<Result<string, AppError>> {
    const all = this.records.all();
    if (!all.ok) return all;
    for (const companion of all.value.filter((record) => record.context === id)) {
      const retired = await this.retire.execute(companion.id);
      if (!retired.ok) return retired;
    }
    return await this.retire.execute(id);
  }
}
