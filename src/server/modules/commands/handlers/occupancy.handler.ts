import { commandsContract } from '../../../../shared/contracts/commands.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { OccupancyService } from '../services/occupancy.service';

type Operation = typeof commandsContract.occupancy;

/** `commands:occupancy`: quantos comandos rodam e quantos esperam, somando as filas de todos os projetos. */
export class OccupancyHandler implements Handler {
  readonly contract = commandsContract.occupancy;

  constructor(private readonly service: OccupancyService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(ok(this.service.execute()));
  }
}
