import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/**
 * Na `.verbo`, as pastas que são do contexto inteiro (vão com o repositório principal): os agentes,
 * as salas, os gatilhos e o arquivo de cada pessoa. O resto (`verbo.yaml`, `sandbox.yaml`,
 * `commands.yaml`, as métricas) é de cada repositório e fica nele.
 */
const STRUCTURE = ['agents', 'rooms', 'triggers', 'people'] as const;

/** A estrutura do contexto na `.verbo` de um repositório, pelo provider com raiz no disco. */
export class StructureRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  /** As pastas da estrutura que têm alguma coisa na `.verbo` do repositório. */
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
   * Copia as pastas da estrutura que têm alguma coisa para a `.verbo` do outro repositório, fiel ao
   * original (as permissões, os links, as pastas vazias), sem tocar na origem. Se uma cópia falha,
   * o que já foi copiado sai do destino e a origem fica como estava. Devolve as pastas copiadas.
   */
  copy(from: string, to: string): Result<readonly string[], AppError> {
    const occupied = this.occupied(from);
    if (!occupied.ok) return occupied;
    const copied: string[] = [];
    for (const folder of occupied.value) {
      const target = `${verboFolderOf(to)}/${folder}`;
      // Uma pasta vazia no destino (sem nada a perder) dá lugar à cópia.
      const empty = this.disk.list(target);
      if (empty.ok && empty.value.length === 0) this.disk.remove(target);
      const done = this.disk.copy(`${verboFolderOf(from)}/${folder}`, target);
      if (!done.ok) {
        this.discard(to, [...copied, folder]);
        return done;
      }
      copied.push(folder);
    }
    return ok(copied);
  }

  /** Apaga as pastas dadas da estrutura na `.verbo` do repositório. */
  discard(project: string, folders: readonly string[]): Result<readonly string[], AppError> {
    for (const folder of folders) {
      const removed = this.disk.remove(`${verboFolderOf(project)}/${folder}`);
      if (!removed.ok) return removed;
    }
    return ok(folders);
  }
}
