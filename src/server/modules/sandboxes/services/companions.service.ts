import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { FoldersPort } from '../../projects/public.port';
import type { RecordsRepository } from '../repositories/records.repository';
import type { FollowService } from './follow.service';
import type { RegisterService } from './register.service';

/** Um sandbox e os que o acompanham. */
export interface Group {
  readonly leader: SandboxRecord;
  readonly companions: readonly SandboxRecord[];
}

/**
 * Os sandboxes que acompanham o de um repositório principal, um por pasta do contexto achada nesta
 * máquina, no mesmo lugar que ele: o da raiz do principal leva o da raiz de cada pasta; o de uma
 * worktree, o da worktree de cada pasta na mesma branch (criada quando falta). Os que já existem
 * voltam como estão; os novos nascem parados, sem portas. Uma pasta que não deu para acompanhar (a
 * branch presa em outra pasta, um repositório que não responde) fica de fora: o resto segue. Um
 * sandbox que já acompanha outro, ou uma vaga de testes, não leva nenhum.
 */
export class CompanionsService {
  constructor(
    private readonly folders: FoldersPort,
    private readonly records: RecordsRepository,
    private readonly register: RegisterService,
    private readonly follow: FollowService,
  ) {}

  async execute(id: string): Promise<Result<Group, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const leader = record.value;
    if (leader.context !== undefined || leader.kind === 'slot')
      return ok({ leader, companions: [] });
    const located = await this.folders.execute(leader.project);
    if (!located.ok) return located;
    const companions: SandboxRecord[] = [];
    for (const { path } of located.value) {
      if (path === null) continue;
      const companion = await this.companion(path, leader);
      if (companion !== null) companions.push(companion);
    }
    return ok({ leader, companions });
  }

  /** O sandbox da pasta no lugar do principal (o que já existe, ou um novo); `null` sem ele. */
  private async companion(folder: string, leader: SandboxRecord): Promise<SandboxRecord | null> {
    const all = this.records.all();
    if (!all.ok) return null;
    const root = leader.path === leader.project;
    const known = all.value.find(
      (other) =>
        other.kind !== 'slot' &&
        (root
          ? other.path === folder
          : other.project === folder && other.path !== folder && other.branch === leader.branch),
    );
    const found = known === undefined ? await this.fresh(folder, leader, root) : ok(known);
    if (!found.ok || found.value === null) return null;
    if (found.value.context === leader.id) return found.value;
    const marked = this.records.put({ ...found.value, context: leader.id });
    return marked.ok ? marked.value : null;
  }

  private async fresh(
    folder: string,
    leader: SandboxRecord,
    root: boolean,
  ): Promise<Result<SandboxRecord | null, AppError>> {
    return root ? await this.register.execute(folder) : await this.follow.execute(folder, leader);
  }
}
