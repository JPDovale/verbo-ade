import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ArmScope, Trigger } from '../../../../shared/schemas/trigger.schema';
import type { FilesRepository } from '../repositories/files.repository';
import type { ListService } from './list.service';
import type { ToggleService } from './toggle.service';

/**
 * Liga (ou desliga) um gatilho do projeto (o `ToggleService`) e o devolve como a lista o mostra.
 * Ligar liga para a pessoa e nesta máquina, e os horários de antes ficam para trás. Desligar sem
 * `scope` (o app de antes) desliga para a pessoa, em todas as máquinas.
 */
export class ArmService {
  constructor(
    private readonly files: FilesRepository,
    private readonly toggle: ToggleService,
    private readonly list: ListService,
  ) {}

  async execute(
    project: string,
    slug: string,
    on: boolean,
    scope?: ArmScope,
  ): Promise<Result<Trigger, AppError>> {
    const file = this.files.read(project, slug);
    if (!file.ok) return file;
    const toggled = await this.toggle.execute(project, slug, on, scope ?? 'person');
    if (!toggled.ok) return toggled;
    const listed = await this.list.execute(project);
    if (!listed.ok) return listed;
    const trigger = listed.value.triggers.find((found) => found.slug === slug);
    return trigger ? ok(trigger) : fail({ code: 'not-found', message: `Nenhum gatilho ${slug}.` });
  }
}
