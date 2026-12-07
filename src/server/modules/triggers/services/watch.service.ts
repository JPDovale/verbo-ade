import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { isScheduled, type Trigger } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { FireService } from './fire.service';
import type { ListService } from './list.service';
import type { QueueService } from './queue.service';

/** O que uma olhada fez: os gatilhos disparados e os problemas. */
export interface Watch {
  readonly fired: readonly string[];
  readonly problems: readonly string[];
}

/**
 * A olhada nos gatilhos dos pull requests ligados para a pessoa nos projetos abertos: o agente revisa
 * o pull request da vez (o `QueueService`: o mais antigo aberto, rascunho ou não, num commit que ainda não foi
 * revisado), um de cada vez. Enquanto alguma conversa do gatilho roda (a revisão nova, ou uma antiga
 * em que a pessoa escreveu), nada sai. Um commit já revisado não dispara de novo; um commit novo, de
 * outra pessoa, sim. Um pull request que ficou esperando uma pessoa não segura os seguintes.
 */
export class WatchService {
  constructor(
    private readonly list: ListService,
    private readonly queue: QueueService,
    private readonly fire: FireService,
    private readonly clock: ClockProvider,
  ) {}

  async execute(): Promise<Result<Watch, AppError>> {
    const listed = await this.list.execute();
    if (!listed.ok) return listed;
    const fired: string[] = [];
    const problems: string[] = [];
    const watched = listed.value.triggers.filter((trigger) => !isScheduled(trigger));
    for (const trigger of watched.filter((candidate) => candidate.armed && !candidate.running)) {
      const done = await this.handle(trigger);
      if (!done.ok) {
        problems.push(`${trigger.name}: ${done.error.message}`);
        continue;
      }
      if (done.value) fired.push(trigger.slug);
    }
    return ok({ fired, problems });
  }

  /** Revisa o pull request da vez, se ele está pronto e ainda não foi revisado; `true` se disparou. */
  private async handle(trigger: Trigger): Promise<Result<boolean, AppError>> {
    if (isScheduled(trigger)) return ok(false);
    const head = await this.queue.execute(trigger);
    if (!head.ok) return head;
    const turn = head.value;
    if (turn === null) return ok(false);
    const now = this.clock.now();
    if (!now.ok) return now;
    const firing = { scheduled: now.value, late: false, manual: false, turn };
    const run = await this.fire.execute(trigger.project, trigger.slug, firing);
    return run.ok ? ok(true) : run;
  }
}
