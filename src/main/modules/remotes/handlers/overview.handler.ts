import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { OverviewService } from '../services/overview.service';

type Operation = typeof remotesContract.overview;

/** `remotes:overview`: todas as máquinas, a local primeiro, com a conexão e o uso de cada uma. */
export class OverviewHandler implements Handler {
  readonly contract = remotesContract.overview;

  constructor(private readonly service: OverviewService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute();
  }
}
