import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Trigger } from '../../../../shared/schemas/trigger.schema';
import type { FilesRepository } from '../repositories/files.repository';
import type { ListService } from './list.service';
import type { ToggleService } from './toggle.service';

/**
 * Liga (ou desliga) um gatilho do projeto para a pessoa, no arquivo dela em `.verbo/people/`. Ao
 * ligar, os horários de antes ficam para trás: só os de agora em diante disparam nesta máquina.
 */
export class ArmService {
  constructor(
    private readonly files: FilesRepository,
    private readonly toggle: ToggleService,
    private readonly list: ListService,
  ) {}

  async execute(project: string, slug: string, on: boolean): Promise<Result<Trigger, AppError>> {
    const file = this.files.read(project, slug);
    if (!file.ok) return file;
    const toggled = await this.toggle.execute(project, slug, on);
    if (!toggled.ok) return toggled;
    const listed = await this.list.execute(project);
    if (!listed.ok) return listed;
    const trigger = listed.value.triggers.find((found) => found.slug === slug);
    return trigger ? ok(trigger) : fail({ code: 'not-found', message: `Nenhum gatilho ${slug}.` });
  }
}
