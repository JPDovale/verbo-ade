import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/**
 * Na `.verbo`, as pastas que são do contexto inteiro (vão com o repositório principal): os agentes,
 * as salas, os gatilhos e o arquivo de cada pessoa. O resto (`verbo.yaml`, `sandbox.yaml`,
 * `commands.yaml`) é de cada repositório e fica nele.
 */
const STRUCTURE = ['agents', 'rooms', 'triggers', 'people'] as const;

/** A estrutura do contexto na `.verbo` de um repositório, pelo provider com raiz no disco. */
export class StructureRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  /** As pastas da estrutura que já têm alguma coisa na `.verbo` do repositório. */
  occupied(project: string): Result<readonly string[], AppError> {
    const occupied: string[] = [];
    for (const folder of STRUCTURE) {
      const entries = this.disk.list(`${verboFolderOf(project)}/${folder}`);
      if (!entries.ok) return entries;
      if (entries.value.length > 0) occupied.push(folder);
    }
    return ok(occupied);
  }

  /**
   * Leva a estrutura de uma `.verbo` para a outra: copia tudo e só então apaga as de origem (se a
   * cópia falha no meio, a origem continua inteira).
   */
  move(from: string, to: string): Result<readonly string[], AppError> {
    const moved: string[] = [];
    for (const folder of STRUCTURE) {
      const copied = this.copy(
        `${verboFolderOf(from)}/${folder}`,
        `${verboFolderOf(to)}/${folder}`,
      );
      if (!copied.ok) return copied;
      if (copied.value) moved.push(folder);
    }
    for (const folder of moved) {
      const removed = this.disk.remove(`${verboFolderOf(from)}/${folder}`);
      if (!removed.ok) return removed;
    }
    return ok(moved);
  }

  /** Copia a pasta inteira, arquivo por arquivo; diz se havia alguma coisa nela. */
  private copy(from: string, to: string): Result<boolean, AppError> {
    const entries = this.disk.list(from);
    if (!entries.ok) return entries;
    for (const entry of entries.value) {
      const copied =
        entry.kind === 'folder'
          ? this.copy(`${from}/${entry.name}`, `${to}/${entry.name}`)
          : this.file(`${from}/${entry.name}`, `${to}/${entry.name}`);
      if (!copied.ok) return copied;
    }
    return ok(entries.value.length > 0);
  }

  private file(from: string, to: string): Result<boolean, AppError> {
    const bytes = this.disk.readBytes(from);
    if (!bytes.ok) return bytes;
    const written = this.disk.writeBytes(to, bytes.value);
    return written.ok ? ok(true) : written;
  }
}
