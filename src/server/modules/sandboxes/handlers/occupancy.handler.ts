import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { OccupancyService } from '../services/occupancy.service';

type Operation = typeof sandboxesContract.occupancy;

/** `sandboxes:occupancy`: quantos sandboxes estão no ar e quantos esperam, somando todos os projetos. */
export class OccupancyHandler implements Handler {
  readonly contract = sandboxesContract.occupancy;

  constructor(private readonly service: OccupancyService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
