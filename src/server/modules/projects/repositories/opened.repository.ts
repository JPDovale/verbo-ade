import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { type OpenedFile, openedFileStored } from '../../../../shared/schemas/project.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Os projetos abertos nesta máquina, na pasta privada: os caminhos são desta máquina. */
const FILE = 'projects.yaml';

/**
 * `projects.yaml`: os caminhos dos projetos abertos, na ordem em que foram abertos, e onde cada
 * repositório das pastas de um contexto está clonado nesta máquina (sem arquivo, nada).
 */
export class OpenedRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<readonly string[], AppError> {
    const file = this.read();
    return file.ok ? ok(file.value.projects) : file;
  }

  /** Abre o projeto (no fim da lista; já aberto, fica onde está). */
  add(path: string): Result<readonly string[], AppError> {
    const file = this.read();
    if (!file.ok) return file;
    const { projects } = file.value;
    if (projects.includes(path)) return ok(projects);
    return this.saved({ ...file.value, projects: [...projects, path] });
  }

  /** Fecha o projeto: só sai da lista, os arquivos dele ficam. */
  remove(path: string): Result<readonly string[], AppError> {
    const file = this.read();
    if (!file.ok) return file;
    const projects = file.value.projects.filter((opened) => opened !== path);
    return this.saved({ ...file.value, projects });
  }

  /**
   * Troca um projeto aberto por outro, no mesmo lugar da lista (o outro, se já aberto, sai de onde
   * estava). Se o primeiro não está na lista, o outro só entra no fim: nunca some dela.
   */
  replace(from: string, to: string): Result<readonly string[], AppError> {
    const file = this.read();
    if (!file.ok) return file;
    const others = file.value.projects.filter((opened) => opened !== to);
    const projects = others.includes(from)
      ? others.map((opened) => (opened === from ? to : opened))
      : [...others, to];
    return this.saved({ ...file.value, projects });
  }

  /** Onde cada repositório está clonado nesta máquina, pela chave do `origin` dele. */
  clones(): Result<Readonly<Record<string, string>>, AppError> {
    const file = this.read();
    return file.ok ? ok(file.value.clones ?? {}) : file;
  }

  /** Anota onde está, nesta máquina, o clone do repositório dessa chave. */
  clone(key: string, path: string): Result<Readonly<Record<string, string>>, AppError> {
    const file = this.read();
    if (!file.ok) return file;
    const clones = { ...file.value.clones, [key]: path };
    const written = this.write({ ...file.value, clones });
    return written.ok ? ok(clones) : written;
  }

  private read(): Result<OpenedFile, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({ version: 1, projects: [] }) : data;
    const file = openedFileStored.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-projects', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data);
  }

  private saved(file: OpenedFile): Result<readonly string[], AppError> {
    const written = this.write(file);
    return written.ok ? ok(file.projects) : written;
  }

  private write(file: OpenedFile): Result<OpenedFile, AppError> {
    const written = this.documents.writeData(FILE, file);
    return written.ok ? ok(file) : written;
  }
}
