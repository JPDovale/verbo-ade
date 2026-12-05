import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DeadlinesProvider, type Limits } from '../deadlines.provider';

/** Prazos fixos para as specs: 6 horas por turno e 10 minutos por pedido sem pessoa (ou os dados). */
export class FixedMock extends DeadlinesProvider {
  constructor(private readonly given: Limits = { turn: 21_600_000, unattendedAsk: 600_000 }) {
    super();
  }

  override limits(): Result<Limits, AppError> {
    return ok(this.given);
  }
}
