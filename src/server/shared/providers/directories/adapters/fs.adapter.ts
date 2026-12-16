import type { Dirent } from 'node:fs';
import { access, opendir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  DirectoriesProvider,
  type Directory,
  type Listing,
  type Selection,
} from '../directories.provider';

/** O que marca a raiz de um repositório git: uma pasta ou, numa worktree, um arquivo. */
const GIT = '.git';

/** Quantas entradas o sistema entrega de cada vez: uma pasta grande é lida em poucas idas a ele. */
const BATCH = 256;

/** O que não existe: a pasta, ou um pedaço do caminho que é um arquivo. */
const MISSING: readonly string[] = ['ENOENT', 'ENOTDIR'];

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** O código do erro do sistema (`ENOENT`…), quando ele tem um. */
function codeOf(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : '';
}

/** Se a entrada é uma pasta; um atalho vale pelo destino, e o que não se lê não é pasta. */
async function isFolder(folder: string, entry: Dirent): Promise<boolean> {
  if (entry.isDirectory()) return true;
  if (!entry.isSymbolicLink()) return false;
  try {
    return (await stat(join(folder, entry.name))).isDirectory();
  } catch {
    return false;
  }
}

/**
 * As pastas que a seleção quer, lidas aos poucos: achada uma além do limite, a leitura para ali (o
 * resto da pasta nem é lido) e a listagem diz que foi cortada.
 */
async function wantedFolders(
  folder: string,
  selection: Selection,
): Promise<Pick<Listing, 'folders' | 'truncated'>> {
  const folders: Directory[] = [];
  for await (const entry of await opendir(folder, { bufferSize: BATCH })) {
    const counts = selection.wanted(entry.name) && (await isFolder(folder, entry));
    if (counts && folders.length === selection.limit) return { folders, truncated: true };
    if (counts) folders.push({ name: entry.name, path: join(folder, entry.name) });
  }
  return { folders, truncated: false };
}

/** As pastas do disco pelo `node:fs`, a partir da pasta pessoal que a montagem tira do sistema. */
export class FsAdapter extends DirectoriesProvider {
  constructor(private readonly home: string) {
    super();
  }

  override personal(): Result<string, AppError> {
    return ok(this.home);
  }

  override async list(path: string, selection: Selection): Promise<Result<Listing, AppError>> {
    const folder = resolve(path);
    try {
      if (!(await stat(folder)).isDirectory())
        return fail({ code: 'not-a-folder', message: `${folder} não é uma pasta.` });
      const above = dirname(folder);
      const inside = await wantedFolders(folder, selection);
      return ok({ path: folder, parent: above === folder ? null : above, ...inside });
    } catch (error) {
      if (MISSING.includes(codeOf(error)))
        return fail({ code: 'not-found', message: `${folder} não existe.` });
      return fail({ code: 'io-failed', message: `${folder}: ${reason(error)}` });
    }
  }

  override async repository(path: string): Promise<Result<boolean, AppError>> {
    try {
      await access(join(path, GIT));
      return ok(true);
    } catch {
      return ok(false);
    }
  }
}
