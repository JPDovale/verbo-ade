import { isoOf } from '../../../../shared/kernel/calendar';
import { lastRun, nextRun, parseCron } from '../../../../shared/kernel/cron';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { isScheduled, type Trigger } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { StateRepository } from '../repositories/state.repository';
import type { FireService } from './fire.service';
import type { ListService } from './list.service';

/** Passou disso depois do horário, o disparo conta como atrasado (a máquina estava desligada). */
const LATE_MS = 2 * 60_000;

/** O que uma conferência fez: os gatilhos disparados, o próximo horário de um ligado e os problemas. */
export interface Tick {
  readonly fired: readonly string[];
  readonly next: string | null;
  readonly problems: readonly string[];
}

/** O que fazer com um gatilho ligado agora: nada, marcar o começo da contagem ou disparar um horário. */
type Due =
  | { readonly kind: 'none' }
  | { readonly kind: 'start' }
  | { readonly kind: 'fire'; readonly at: number };

/**
 * A conferência dos gatilhos de horário ligados para a pessoa nos projetos abertos: o último horário do cron até
 * agora que ainda não foi tratado dispara uma vez, mesmo que tenha passado com a máquina desligada
 * (vários horários perdidos viram um disparo só). O horário é marcado como tratado antes do disparo,
 * para nunca disparar duas vezes. Um gatilho que esta máquina nunca viu ligado só começa a contar.
 */
export class TickService {
  constructor(
    private readonly list: ListService,
    private readonly state: StateRepository,
    private readonly fire: FireService,
    private readonly clock: ClockProvider,
  ) {}

  async execute(): Promise<Result<Tick, AppError>> {
    const listed = await this.list.execute();
    if (!listed.ok) return listed;
    const now = this.clock.now();
    if (!now.ok) return now;
    const instant = Date.parse(now.value);
    const fired: string[] = [];
    // Os arquivos que não se leem a interface mostra; aqui ficam os problemas dos disparos.
    const problems: string[] = [];
    const upcoming: number[] = [];
    // Os da fila dos pull requests têm a rotina deles (o `WatchService`).
    const scheduled = listed.value.triggers.filter(isScheduled);
    for (const trigger of scheduled.filter((candidate) => candidate.armed)) {
      const cron = parseCron(trigger.cron);
      if (!cron.ok) continue;
      const next = nextRun(cron.value, instant, trigger.timezone);
      if (next !== null) upcoming.push(next);
      const due = this.dueOf(trigger, lastRun(cron.value, instant, trigger.timezone));
      if (!due.ok) {
        problems.push(`${trigger.name}: ${due.error.message}`);
        continue;
      }
      const done = await this.handle(trigger, due.value, now.value, instant);
      if (!done.ok) {
        problems.push(`${trigger.name}: ${done.error.message}`);
        continue;
      }
      if (done.value) fired.push(trigger.slug);
    }
    const next = upcoming.length === 0 ? null : isoOf(Math.min(...upcoming));
    return ok({ fired, next, problems });
  }

  /** O que o gatilho deve agora, pelo último horário do cron e pelo último tratado. */
  private dueOf(trigger: Trigger, last: number | null): Result<Due, AppError> {
    const state = this.state.read(trigger.project, trigger.slug);
    if (!state.ok) return state;
    if (state.value === null) return ok({ kind: 'start' });
    const handled = Date.parse(state.value.handled);
    return last !== null && last > handled ? ok({ kind: 'fire', at: last }) : ok({ kind: 'none' });
  }

  /** Trata o gatilho; `true` se ele disparou. */
  private async handle(
    trigger: Trigger,
    due: Due,
    now: string,
    instant: number,
  ): Promise<Result<boolean, AppError>> {
    if (due.kind === 'none') return ok(false);
    const at = due.kind === 'fire' ? isoOf(due.at) : now;
    const handled = this.state.handle(trigger.project, trigger.slug, at);
    if (!handled.ok) return handled;
    if (due.kind === 'start') return ok(false);
    const late = instant - due.at > LATE_MS;
    const run = await this.fire.execute(trigger.project, trigger.slug, {
      scheduled: at,
      late,
      manual: false,
    });
    return run.ok ? ok(true) : run;
  }
}
