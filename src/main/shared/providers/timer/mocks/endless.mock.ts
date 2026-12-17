import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { TimerProvider } from '../timer.provider';

/** A espera que não acaba. */
function never(): void {
  // Nada a fazer.
}

/**
 * Uma espera que nunca acaba para as durações dadas (as outras acabam na hora) e anota quanto
 * pediram: um fluxo que termina com ela não dependeu dessas esperas (um teto que só cobre o raro).
 */
export class EndlessMock extends TimerProvider {
  readonly sleeps: number[] = [];

  constructor(private readonly endless: readonly number[]) {
    super();
  }

  override sleep(ms: number): Promise<Result<true, AppError>> {
    this.sleeps.push(ms);
    return this.endless.includes(ms) ? new Promise(never) : Promise.resolve(ok(true));
  }
}
