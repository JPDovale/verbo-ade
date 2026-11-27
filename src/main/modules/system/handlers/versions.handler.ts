import { systemContract } from '../../../../shared/contracts/system.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { VersionsService } from '../services/versions.service';

type Versions = typeof systemContract.versions;

/** `system:versions`: as versões do runtime. */
export class VersionsHandler implements Handler {
  readonly contract = systemContract.versions;

  constructor(private readonly service: VersionsService) {}

  handle(_input: InputOf<Versions>): Promise<Result<OutputOf<Versions>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
