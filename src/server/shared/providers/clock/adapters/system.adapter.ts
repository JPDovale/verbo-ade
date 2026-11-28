import { randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ClockProvider } from '../clock.provider';

/** O relógio do sistema, os bytes aleatórios do `node:crypto` e os timers do Node. */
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

  override async sleep(ms: number): Promise<Result<true, AppError>> {
    await pause(ms, undefined, { ref: false });
    return ok(true);
  }
}
