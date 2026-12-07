import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { isScheduled, type TriggerRun } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { FilesRepository } from '../repositories/files.repository';
import type { FireService } from './fire.service';
import type { QueueService } from './queue.service';

/**
 * O disparo à mão, pela pessoa, fora do horário: um gatilho de horário dispara agora; um dos pull
 * requests revisa o da vez (o mais antigo ainda não revisado; sem nenhum, o mais antigo aberto, de
 * novo). A execução que ainda roda segue sem outra por cima (o `FireService`).
 */
export class ManualService {
  constructor(
    private readonly files: FilesRepository,
    private readonly queue: QueueService,
    private readonly fire: FireService,
    private readonly clock: ClockProvider,
  ) {}

  async execute(project: string, slug: string): Promise<Result<TriggerRun, AppError>> {
    const file = this.files.read(project, slug);
    if (!file.ok) return file;
    if (isScheduled(file.value)) return await this.fire.execute(project, slug);
    const { reviewers, bases } = file.value;
    const head = await this.queue.execute({ project, slug, reviewers, bases }, true);
    if (!head.ok) return head;
    if (head.value === null)
      return fail({
        code: 'no-pull',
        message:
          bases === undefined
            ? 'Nenhum pull request aberto no repositório.'
            : `Nenhum pull request aberto para ${bases.join(', ')}.`,
      });
    const now = this.clock.now();
    if (!now.ok) return now;
    const firing = { scheduled: now.value, late: false, manual: true, turn: head.value };
    return await this.fire.execute(project, slug, firing);
  }
}
