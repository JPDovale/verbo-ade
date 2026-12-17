import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Trigger } from '../../../../shared/schemas/trigger.schema';
import type { ListService } from './list.service';
import type { ToggleService } from './toggle.service';
import type { Saving, WriteService } from './write.service';

/**
 * Grava um gatilho do projeto (o `WriteService`) e o devolve como a lista o mostra. Um novo já sai
 * ligado para quem o criou e nesta máquina; sem o `user.name` do git, fica gravado, só não liga.
 */
export class SaveService {
  constructor(
    private readonly write: WriteService,
    private readonly toggle: ToggleService,
    private readonly list: ListService,
  ) {}

  async execute(saving: Saving): Promise<Result<Trigger, AppError>> {
    const written = this.write.execute(saving);
    if (!written.ok) return written;
    if (saving.slug === undefined) {
      const armed = await this.toggle.execute(saving.project, written.value, true, 'machine');
      if (!armed.ok && armed.error.code !== 'no-person') return armed;
    }
    return await this.found(saving.project, written.value);
  }

  private async found(project: string, slug: string): Promise<Result<Trigger, AppError>> {
    const listed = await this.list.execute(project);
    if (!listed.ok) return listed;
    const trigger = listed.value.triggers.find((candidate) => candidate.slug === slug);
    return trigger ? ok(trigger) : fail({ code: 'not-found', message: `Nenhum gatilho ${slug}.` });
  }
}
