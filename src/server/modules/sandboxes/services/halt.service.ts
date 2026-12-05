import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { RecordsRepository } from '../repositories/records.repository';

/**
 * Para só os containers dos serviços dados de um sandbox (a aplicação e os outros containers
 * continuam, e a escolha da próxima subida fica como está); devolve os que estavam no ar e pararam.
 */
export class HaltService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly containers: ContainersProvider,
  ) {}

  async execute(
    id: string,
    services: readonly string[],
  ): Promise<Result<readonly string[], AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    return await this.containers.halt(sidecarOf(record.value), services);
  }
}
