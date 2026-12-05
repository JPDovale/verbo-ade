import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Project } from '../../../../shared/schemas/project.schema';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { PersonService } from './person.service';

/** O nome da última pasta do caminho (com barras do Unix ou do Windows). */
function folderName(path: string): string {
  return (
    path
      .split(/[\\/]/)
      .filter((part) => part !== '')
      .pop() ?? path
  );
}

/** Um projeto pelo caminho: o nome (o do `verbo.yaml`, senão o da pasta) e quem é a pessoa nele. */
export class DescribeService {
  constructor(
    private readonly manifests: ManifestsRepository,
    private readonly people: PersonService,
  ) {}

  async execute(path: string): Promise<Result<Project, AppError>> {
    const manifest = this.manifests.read(path);
    if (!manifest.ok) return manifest;
    const person = await this.people.execute(path);
    if (!person.ok) return person;
    return ok({ path, name: manifest.value?.name ?? folderName(path), person: person.value });
  }
}
