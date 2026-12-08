import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { personFileStored } from '../../../../shared/schemas/project.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/**
 * Na `.verbo`, as pastas que são do contexto inteiro (vão com o repositório principal): os agentes,
 * as salas, os gatilhos e o arquivo de cada pessoa. O resto (`verbo.yaml`, `sandbox.yaml`,
 * `commands.yaml`, as métricas) é de cada repositório e fica nele.
 */
const STRUCTURE = ['agents', 'rooms', 'triggers', 'people'] as const;

/** O manifesto, na `.verbo`: o único arquivo que não conta como configuração (o resto é dele). */
const MANIFEST = 'verbo.yaml';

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
   * O que a `.verbo` do repositório já tem além do manifesto: as pastas com alguma coisa e os
   * arquivos (a receita do sandbox, a fila de comandos, as métricas, a estrutura). Sem `.verbo`, nada.
   */
  configured(project: string): Result<readonly string[], AppError> {
    const entries = this.disk.list(verboFolderOf(project));
    if (!entries.ok) return entries;
    const found: string[] = [];
    for (const entry of entries.value) {
      if (entry.name === MANIFEST) continue;
      const inside =
        entry.kind === 'folder'
          ? this.disk.list(`${verboFolderOf(project)}/${entry.name}`)
          : ok([entry]);
      if (!inside.ok) return inside;
      if (inside.value.length > 0) found.push(entry.name);
    }
    return ok(found.toSorted());
  }

  /**
   * Desliga os gatilhos de todas as pessoas na `.verbo` do repositório: o arquivo de cada uma perde a
   * lista `triggers` (os runtimes e as contas ficam). Um arquivo fora do formato é um erro: sem ler
   * o que está ligado, não há como garantir que tudo desligou. Devolve quem tinha algum ligado.
   */
  disarm(project: string): Result<readonly string[], AppError> {
    const folder = `${verboFolderOf(project)}/people`;
    const entries = this.disk.list(folder);
    if (!entries.ok) return entries;
    const disarmed: string[] = [];
    for (const entry of entries.value.filter(({ kind }) => kind === 'file')) {
      const done = this.disarmOne(`${folder}/${entry.name}`);
      if (!done.ok) return done;
      if (done.value) disarmed.push(entry.name);
    }
    return ok(disarmed);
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

  /** Tira os gatilhos do arquivo de uma pessoa: se ela tinha algum ligado. */
  private disarmOne(path: string): Result<boolean, AppError> {
    const data = this.disk.readData(path);
    if (!data.ok) return data;
    const person = personFileStored.safeParse(data.value);
    if (!person.success)
      return fail({ code: 'invalid-person', message: `${path}: ${describeIssues(person.error)}` });
    const { triggers, ...rest } = person.data;
    if (triggers === undefined) return ok(false);
    const written = this.disk.writeData(path, rest);
    return written.ok ? ok(true) : written;
  }
}
