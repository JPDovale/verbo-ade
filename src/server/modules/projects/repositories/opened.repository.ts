import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { openedFileStored } from '../../../../shared/schemas/project.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Os projetos abertos nesta máquina, na pasta privada: os caminhos são desta máquina. */
const FILE = 'projects.yaml';

/** `projects.yaml`: os caminhos dos projetos abertos, na ordem em que foram abertos (sem arquivo, nenhum). */
export class OpenedRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<readonly string[], AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = openedFileStored.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-projects', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.projects);
  }

  /** Abre o projeto (no fim da lista; já aberto, fica onde está). */
  add(path: string): Result<readonly string[], AppError> {
    const current = this.all();
    if (!current.ok) return current;
    return current.value.includes(path) ? current : this.save([...current.value, path]);
  }

  /** Fecha o projeto: só sai da lista, os arquivos dele ficam. */
  remove(path: string): Result<readonly string[], AppError> {
    const current = this.all();
    if (!current.ok) return current;
    return this.save(current.value.filter((opened) => opened !== path));
  }

  private save(projects: readonly string[]): Result<readonly string[], AppError> {
    const written = this.documents.writeData(FILE, { version: 1, projects });
    return written.ok ? ok(projects) : written;
  }
}
