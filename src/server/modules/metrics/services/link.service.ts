import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { ChatPull } from '../../../../shared/schemas/metrics.schema';
import type { PullsRepository } from '../repositories/pulls.repository';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { AttributeService } from './attribute.service';

/**
 * Vincula o PR à conversa local, aos dados da execução em andamento (quando há uma) e, se a conversa
 * é de um fluxo de agentes, à tarefa no projeto: o PR conta para a tarefa mesmo aberto num turno que
 * não virou execução.
 */
export class LinkService {
  constructor(
    private readonly pulls: PullsRepository,
    private readonly runs: RunsRepository,
    private readonly records: RecordsRepository,
    private readonly attribute: AttributeService,
  ) {}

  execute(link: ChatPull): Result<ChatPull, AppError> {
    const url = link.url.toLowerCase();
    const interactions = this.attribute.execute(link.chat, url, link.openedByAgent);
    const linked = this.pulls.add({
      ...link,
      url,
      ...(interactions === undefined ? {} : { humanInteractionsBeforeOpen: interactions }),
    });
    if (!linked.ok) return linked;
    const taskId = this.runs.taskOf(link.chat);
    if (taskId === undefined) return linked;
    const { humanInteractionsBeforeOpen } = linked.value;
    const recorded = this.records.linkTask(link.project, {
      version: 1,
      taskId,
      url,
      openedByAgent: linked.value.openedByAgent,
      ...(humanInteractionsBeforeOpen === undefined ? {} : { humanInteractionsBeforeOpen }),
    });
    return recorded.ok ? linked : recorded;
  }
}
