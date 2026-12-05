import { background } from '../../../../shared/kernel/background';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type {
  DeadlinesProvider,
  Limits,
} from '../../../shared/providers/deadlines/deadlines.provider';

/**
 * Os prazos dos turnos: chama `passed` com o prazo do tipo (em ms) quando ele passa. Sem relógio, ou
 * sem prazo para o tipo, nada; um relógio que falha não interrompe nada.
 */
export class DeadlineService {
  constructor(
    private readonly clock?: ClockProvider,
    private readonly deadlines?: DeadlinesProvider,
  ) {}

  execute(kind: keyof Limits, passed: (ms: number) => void): void {
    const limits = this.deadlines?.limits();
    const ms = limits?.ok ? limits.value[kind] : null;
    const { clock } = this;
    if (ms === null || clock === undefined) return;
    background(
      async () => {
        const slept = await clock.sleep(ms);
        if (slept.ok) passed(ms);
      },
      () => {
        // Um relógio que falha não interrompe nada: o turno segue sem esse prazo.
      },
    );
  }
}
