import { testsContract } from '../../../../shared/contracts/tests.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { OccupancyService } from '../services/occupancy.service';

type Operation = typeof testsContract.occupancy;

/** `tests:occupancy`: quantas execuções rodam e quantas esperam, somando todos os projetos. */
export class OccupancyHandler implements Handler {
  readonly contract = testsContract.occupancy;

  constructor(private readonly service: OccupancyService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(ok(this.service.execute()));
  }
}
