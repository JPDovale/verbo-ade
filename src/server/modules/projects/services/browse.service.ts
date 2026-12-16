import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Browsed } from '../../../../shared/schemas/remote.schema';
import type { DirectoriesProvider } from '../../../shared/providers/directories/directories.provider';

/** Quantas pastas vão de uma vez: uma pasta com milhares não trava a interface (nem o `ssh`). */
const LIMIT = 500;

/**
 * As pastas de dentro de uma pasta da máquina do servidor, para a interface escolher a de um projeto
 * sem o diálogo do sistema (que numa máquina remota não enxerga): sem caminho, a pasta pessoal do
 * usuário do servidor. Só as pastas, sem as ocultas (o nome começa com `.`), em ordem alfabética, as
 * primeiras 500, cada uma dizendo se é a raiz de um repositório git.
 */
export class BrowseService {
  constructor(private readonly directories: DirectoriesProvider) {}

  execute(path: string | null): Result<Browsed, AppError> {
    const start = path === null ? this.directories.personal() : ok(path);
    if (!start.ok) return start;
    const listed = this.directories.list(start.value);
    if (!listed.ok) return listed;
    const folders = listed.value.folders
      .filter((folder) => !folder.name.startsWith('.'))
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .slice(0, LIMIT)
      .map((folder) => ({ ...folder, repository: this.isRepository(folder.path) }));
    return ok({ path: listed.value.path, parent: listed.value.parent, folders });
  }

  /** Só as pastas que vão são conferidas; a que não se deixa conferir não é dada por repositório. */
  private isRepository(path: string): boolean {
    const found = this.directories.repository(path);
    return found.ok && found.value;
  }
}
