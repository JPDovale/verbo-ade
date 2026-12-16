import { existsSync, readdirSync, statSync, type Dirent } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DirectoriesProvider, type Directory, type Listing } from '../directories.provider';

/** O que marca a raiz de um repositório git: uma pasta ou, numa worktree, um arquivo. */
const GIT = '.git';

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Se a entrada é uma pasta; um atalho vale pelo destino, e o que não se lê não é pasta. */
function isFolder(folder: string, entry: Dirent): boolean {
  if (entry.isDirectory()) return true;
  if (!entry.isSymbolicLink()) return false;
  try {
    return statSync(join(folder, entry.name)).isDirectory();
  } catch {
    return false;
  }
}

/** As pastas do disco pelo `node:fs`, a partir da pasta pessoal que a montagem tira do sistema. */
export class FsAdapter extends DirectoriesProvider {
  constructor(private readonly home: string) {
    super();
  }

  override personal(): Result<string, AppError> {
    return ok(this.home);
  }

  override list(path: string): Result<Listing, AppError> {
    const folder = resolve(path);
    try {
      const found = statSync(folder, { throwIfNoEntry: false });
      if (found === undefined) return fail({ code: 'not-found', message: `${folder} não existe.` });
      if (!found.isDirectory())
        return fail({ code: 'not-a-folder', message: `${folder} não é uma pasta.` });
      const folders = readdirSync(folder, { withFileTypes: true })
        .filter((entry) => isFolder(folder, entry))
        .map((entry): Directory => ({ name: entry.name, path: join(folder, entry.name) }));
      const above = dirname(folder);
      return ok({ path: folder, parent: above === folder ? null : above, folders });
    } catch (error) {
      return fail({ code: 'io-failed', message: `${folder}: ${reason(error)}` });
    }
  }

  override repository(path: string): Result<boolean, AppError> {
    return ok(existsSync(join(path, GIT)));
  }
}
