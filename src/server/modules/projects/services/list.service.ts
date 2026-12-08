import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Project } from '../../../../shared/schemas/project.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { HomeProvider } from '../../../shared/providers/home/home.provider';
import type { OpenedRepository } from '../repositories/opened.repository';
import type { DescribeService } from './describe.service';

export interface Projects {
  readonly projects: Project[];
  /** Os projetos abertos que não deu para ler (o `verbo.yaml` fora do formato, o git falhou). */
  readonly invalid: Finding[];
}

/**
 * Os projetos abertos nesta máquina, na ordem em que foram abertos; um que é pasta do contexto de
 * outro aberto diz qual (`primary`), para o seletor mostrar só os contextos.
 */
export class ListService {
  constructor(
    private readonly opened: OpenedRepository,
    private readonly describe: DescribeService,
    private readonly home?: HomeProvider,
  ) {}

  async execute(): Promise<Result<Projects, AppError>> {
    const paths = this.opened.all();
    if (!paths.ok) return paths;
    const projects: Project[] = [];
    const invalid: Finding[] = [];
    for (const path of paths.value) {
      const project = await this.describe.execute(path);
      if (project.ok) projects.push({ ...project.value, ...this.primaryOf(path) });
      else invalid.push({ scope: 'project', path, message: project.error.message });
    }
    return ok({ projects, invalid });
  }

  /** O principal de que o projeto é pasta, se é de outro. */
  private primaryOf(path: string): { primary?: string } {
    const home = this.home?.home(path);
    return home?.ok === true && home.value !== path ? { primary: home.value } : {};
  }
}
