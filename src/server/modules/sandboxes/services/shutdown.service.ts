import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RunsRepository } from '../repositories/runs.repository';
import type { StopService } from './stop.service';

/**
 * Para todo sandbox que está rodando: quando o servidor sai, as aplicações saem com ele (ninguém fica
 * órfão segurando uma porta).
 */
export class ShutdownService {
  constructor(
    private readonly runs: RunsRepository,
    private readonly stop: StopService,
  ) {}

  async execute(): Promise<Result<string[], AppError>> {
    const active = this.runs.active();
    await Promise.all(active.map((id) => this.stop.execute(id)));
    return ok(active);
  }
}
