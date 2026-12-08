import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { OpenedRepository } from '../repositories/opened.repository';
import type { DescribeService } from './describe.service';
import type { FoldersService } from './folders.service';

/** Uma pasta do contexto que está nesta máquina: o nome e onde. */
export interface Nearby {
  readonly name: string;
  readonly path: string;
}

/**
 * As outras pastas do contexto em que uma pasta está, das que existem nesta máquina: sendo ela o
 * repositório principal de um projeto aberto, as pastas dele; sendo uma das pastas, o principal e as
 * outras. Fora de qualquer contexto, nenhuma.
 */
export class ContextService {
  constructor(
    private readonly opened: OpenedRepository,
    private readonly folders: FoldersService,
    private readonly describe: DescribeService,
  ) {}

  async execute(path: string): Promise<Result<Nearby[], AppError>> {
    const projects = this.opened.all();
    if (!projects.ok) return projects;
    for (const project of projects.value) {
      const folders = await this.folders.execute(project);
      if (!folders.ok) continue;
      const here = folders.value.flatMap(({ name, path: at }) =>
        at === null ? [] : [{ name, path: at }],
      );
      if (project === path) return ok(here);
      if (!here.some((folder) => folder.path === path)) continue;
      const primary = await this.describe.execute(project);
      const named = primary.ok ? primary.value.name : project;
      return ok([{ name: named, path: project }, ...here.filter((folder) => folder.path !== path)]);
    }
    return ok([]);
  }
}
