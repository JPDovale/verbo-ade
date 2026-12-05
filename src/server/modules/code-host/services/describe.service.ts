import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { CodeHost } from '../../../../shared/schemas/code-host.schema';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';

/** A hospedagem do código desta máquina como o adapter dela a declara, para a interface mostrar. */
export class DescribeService {
  constructor(private readonly host: CodeHostProvider) {}

  execute(): Result<CodeHost, AppError> {
    return ok(this.host.descriptor);
  }
}
