import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../repositories/records.repository';

/** O último nome de um caminho (`/repos/loja` → `loja`). */
function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

/**
 * O sandbox de uma pasta, pelo caminho dela: a pasta de quem chamou (a raiz do projeto, ou a worktree
 * de um agente) já é onde a aplicação sobe, na branch em que ela está; o sandbox não cria cópia nem
 * branch, só dá a ela portas e containers que não disputam com outras execuções. Uma pasta tem um
 * sandbox só: o que já existe volta como está. O novo ganha a pasta do `docker` na pasta dos
 * sandboxes (nunca ao lado da pasta de quem chamou) e é gravado ainda sem portas.
 */
export class RegisterService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly git: GitProvider,
    private readonly folders: DocumentsProvider,
    private readonly clock: ClockProvider,
  ) {}

  execute(folder: string): Result<SandboxRecord, AppError> {
    const all = this.records.all();
    if (!all.ok) return all;
    const own = all.value.find((record) => record.path === folder && record.kind !== 'slot');
    if (own !== undefined) return ok(own);
    const project = this.git.main(folder);
    if (!project.ok) return project;
    const branch = this.git.current(folder);
    if (!branch.ok) return branch;
    const name = branch.value ?? baseName(folder);
    const stamp = this.stamp(name);
    if (!stamp.ok) return stamp;
    return this.records.put({
      ...stamp.value,
      project: project.value,
      name,
      path: folder,
      from: branch.value ?? 'HEAD',
      branch: branch.value,
      ports: {},
      open: null,
      prepared: false,
      kind: 'sandbox',
    });
  }

  /** O id do sandbox novo (o nome e um sufixo), quando ele nasce e a pasta do `docker` dele. */
  private stamp(name: string): Result<{ id: string; created: string; sidecar: string }, AppError> {
    const token = this.clock.token();
    if (!token.ok) return token;
    const created = this.clock.now();
    if (!created.ok) return created;
    const id = `${slugify(name) || 'sandbox'}-${token.value.slice(0, 6)}`;
    const sidecar = this.folders.prepare(`${id}.docker`);
    return sidecar.ok ? ok({ id, created: created.value, sidecar: sidecar.value }) : sidecar;
  }
}
