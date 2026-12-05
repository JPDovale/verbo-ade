import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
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

/** O chat que pede a aplicação de uma pasta por um caminho, e a pasta em que ele trabalha. */
export interface Owner {
  readonly chat: string;
  readonly home: string;
}

/** A pasta do sandbox e o chat que a pediu por um caminho (na pasta do próprio chat, nenhum). */
interface Placed {
  readonly folder: string;
  readonly chat?: string;
}

/**
 * O sandbox de uma pasta, pelo caminho dela: a pasta de quem chamou (a raiz do projeto, ou a worktree
 * de um agente) já é onde a aplicação sobe, na branch em que ela está; o sandbox não cria cópia nem
 * branch, só dá a ela portas e containers que não disputam com outras execuções. Uma pasta tem um
 * sandbox só: o que já existe volta como está. O novo ganha a pasta do `docker` na pasta dos
 * sandboxes (nunca ao lado da pasta de quem chamou) e é gravado ainda sem portas. Com `owner` (um
 * chat que deu o caminho de outra pasta), a pasta é a raiz da worktree desse caminho, desde que seja
 * do mesmo projeto do chat (um chat não sobe a aplicação de outro repositório), e o sandbox novo fica
 * anotado como do chat.
 */
export class RegisterService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly git: GitProvider,
    private readonly folders: DocumentsProvider,
    private readonly clock: ClockProvider,
  ) {}

  async execute(given: string, owner?: Owner): Promise<Result<SandboxRecord, AppError>> {
    const placed =
      owner === undefined ? ok<Placed>({ folder: given }) : await this.placed(given, owner);
    if (!placed.ok) return placed;
    const { folder, chat } = placed.value;
    const known = this.known(folder);
    if (!known.ok) return known;
    return known.value === undefined ? await this.fresh(folder, chat) : ok(known.value);
  }

  /** O sandbox novo da pasta, na branch em que ela está, ainda sem portas. */
  private async fresh(
    folder: string,
    chat: string | undefined,
  ): Promise<Result<SandboxRecord, AppError>> {
    const project = await this.git.main(folder);
    if (!project.ok) return project;
    const branch = await this.git.current(folder);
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
      ...(chat === undefined ? {} : { chat }),
    });
  }

  /** O sandbox que a pasta já tem (as vagas de testes não contam). */
  private known(folder: string): Result<SandboxRecord | undefined, AppError> {
    const all = this.records.all();
    if (!all.ok) return all;
    return ok(all.value.find((record) => record.path === folder && record.kind !== 'slot'));
  }

  /** A raiz da worktree do caminho dado, se é do projeto do chat. */
  private async placed(given: string, { chat, home }: Owner): Promise<Result<Placed, AppError>> {
    const root = await this.git.root(given);
    if (!root.ok)
      return fail({
        code: 'unknown-folder',
        message: `${given} não é a pasta de um repositório git: ${root.error.message}`,
      });
    if (root.value === home) return ok({ folder: home });
    const [own, theirs] = [await this.git.main(home), await this.git.main(root.value)];
    if (!own.ok) return own;
    if (!theirs.ok) return theirs;
    if (own.value !== theirs.value)
      return fail({
        code: 'foreign-folder',
        message: `${given} é de outro repositório (${theirs.value}): o sandbox só sobe worktrees do projeto deste chat (${own.value}).`,
      });
    return ok({ folder: root.value, chat });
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
