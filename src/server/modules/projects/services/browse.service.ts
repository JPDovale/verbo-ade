import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Browsed } from '../../../../shared/schemas/remote.schema';
import type { DirectoriesProvider } from '../../../shared/providers/directories/directories.provider';

/** Em quantas pastas a leitura para: uma pasta com milhares não trava a interface (nem o `ssh`). */
const LIMIT = 500;

/** As pastas ocultas (o nome começa com `.`) não entram. */
function visible(name: string): boolean {
  return !name.startsWith('.');
}

/**
 * As pastas de dentro de uma pasta da máquina do servidor, para a interface escolher a de um projeto
 * sem o diálogo do sistema (que numa máquina remota não enxerga): sem caminho, a pasta pessoal do
 * usuário do servidor. Só as pastas, sem as ocultas, em ordem alfabética, cada uma dizendo se é a
 * raiz de um repositório git. A leitura para em 500 pastas: aí vêm as que o disco deu primeiro, e
 * `truncated` diz que a pasta tem mais.
 */
export class BrowseService {
  constructor(private readonly directories: DirectoriesProvider) {}

  async execute(path: string | null): Promise<Result<Browsed, AppError>> {
    const start = path === null ? this.directories.personal() : ok(path);
    if (!start.ok) return start;
    const listed = await this.directories.list(start.value, { wanted: visible, limit: LIMIT });
    if (!listed.ok) return listed;
    const sorted = listed.value.folders.toSorted((a, b) => a.name.localeCompare(b.name));
    const folders = await Promise.all(
      sorted.map(async ({ name, path: inside }) => ({
        name,
        path: inside,
        repository: await this.isRepository(inside),
      })),
    );
    const { path: read, parent, truncated } = listed.value;
    return ok({ path: read, parent, folders, truncated });
  }

  /** Só as pastas que vão são conferidas; a que não se deixa conferir não é dada por repositório. */
  private async isRepository(path: string): Promise<boolean> {
    const found = await this.directories.repository(path);
    return found.ok && found.value;
  }
}
