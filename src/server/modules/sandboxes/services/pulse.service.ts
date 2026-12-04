import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RunsRepository } from '../repositories/runs.repository';
import type { HealthService } from './health.service';

/**
 * Confere a saúde de cada sandbox no ar (as portas com `health` e a que diz que ele subiu) e a deixa
 * anotada, para a interface mostrar um serviço que caiu com o sandbox ainda de pé. Os que estão
 * subindo já são conferidos pela própria subida. Não conta como uso. Devolve os conferidos.
 */
export class PulseService {
  constructor(
    private readonly runs: RunsRepository,
    private readonly health: HealthService,
  ) {}

  async execute(): Promise<Result<string[], AppError>> {
    const live = this.runs.active().filter((id) => this.runs.status(id) === 'running');
    await Promise.all(live.map((id) => this.health.execute(id)));
    return ok(live);
  }
}
