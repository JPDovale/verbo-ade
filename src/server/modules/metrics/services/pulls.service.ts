import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { pullVerdict, type PullView } from '../../../../shared/schemas/metrics.schema';
import type { PullsRepository } from '../repositories/pulls.repository';
import type { RecordsRepository } from '../repositories/records.repository';

/** O indicador dos chats usa os vínculos locais e o último estado apurado do PR no projeto. */
export class PullsService {
  constructor(
    private readonly links: PullsRepository,
    private readonly records: RecordsRepository,
  ) {}

  execute(): Result<{ pulls: PullView[] }, AppError> {
    const linked = this.links.list();
    if (!linked.ok) return linked;
    const status = new Map<string, Pick<PullView, 'verdict' | 'events'>>();
    const pulls: PullView[] = [];
    for (const link of linked.value) {
      const key = JSON.stringify([link.project, link.url]);
      let found = status.get(key);
      if (found === undefined) {
        const events = this.records.events(link.project, link.url);
        if (!events.ok) return events;
        found = { verdict: pullVerdict(events.value), events: events.value };
        status.set(key, found);
      }
      pulls.push({ ...link, ...found });
    }
    return ok({ pulls });
  }
}
