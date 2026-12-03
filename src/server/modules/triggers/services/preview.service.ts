import { isoOf } from '../../../../shared/kernel/calendar';
import { nextRun, parseCron } from '../../../../shared/kernel/cron';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';

/** Quantos horários a prévia mostra. */
const COUNT = 5;

/** Os próximos horários de uma expressão cron no fuso, a partir de agora (para conferir antes de gravar). */
export class PreviewService {
  constructor(private readonly clock: ClockProvider) {}

  execute(expression: string, timezone: string): Result<readonly string[], AppError> {
    const cron = parseCron(expression);
    if (!cron.ok) return cron;
    const now = this.clock.now();
    if (!now.ok) return now;
    const next: string[] = [];
    let from = Date.parse(now.value);
    for (let index = 0; index < COUNT; index++) {
      const at = nextRun(cron.value, from, timezone);
      if (at === null) break;
      next.push(isoOf(at));
      from = at;
    }
    return ok(next);
  }
}
