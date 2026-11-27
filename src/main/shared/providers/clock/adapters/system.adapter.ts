import { randomBytes } from 'node:crypto';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ClockProvider } from '../clock.provider';

/** O relógio do sistema e os bytes aleatórios do `node:crypto`. */
export class SystemAdapter extends ClockProvider {
  constructor(private readonly size = 4) {
    super();
  }

  override now(): Result<string, AppError> {
    return ok(new Date().toISOString());
  }

  override token(): Result<string, AppError> {
    return ok(randomBytes(this.size).toString('hex'));
  }
}
