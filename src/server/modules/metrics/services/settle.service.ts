import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { PullsRepository } from '../repositories/pulls.repository';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Confere que todo PR vinculado a uma conversa de um fluxo de agentes está gravado na tarefa dele,
 * no projeto (os vínculos de antes da gravação por tarefa, ou um que falhou ao gravar). Roda quando o
 * servidor sobe e de tempos em tempos; o que já está lá fica como está.
 */
export class SettleService {
  constructor(
    private readonly pulls: PullsRepository,
    private readonly runs: RunsRepository,
    private readonly records: RecordsRepository,
  ) {}

  execute(): Result<number, AppError> {
    const links = this.pulls.list();
    if (!links.ok) return links;
    let settled = 0;
    for (const link of links.value) {
      const taskId = this.runs.taskOf(link.chat);
      if (taskId === undefined) continue;
      const { humanInteractionsBeforeOpen } = link;
      const recorded = this.records.linkTask(link.project, {
        version: 1,
        taskId,
        url: link.url,
        openedByAgent: link.openedByAgent,
        ...(humanInteractionsBeforeOpen === undefined ? {} : { humanInteractionsBeforeOpen }),
      });
      if (!recorded.ok) return recorded;
      settled += 1;
    }
    return ok(settled);
  }
}
