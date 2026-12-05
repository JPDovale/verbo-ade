import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';

/** O nome do registro de uma vaga: o que a acha de novo (o projeto e o número dela). */
function nameOf(slot: number): string {
  return `tests-${String(slot)}`;
}

/**
 * A cópia de uma vaga da fila de testes de um projeto, já com a foto de uma execução: uma worktree
 * do projeto (na pasta dos sandboxes), registrada como um sandbox de tipo `slot` (reserva portas
 * como eles, mas não aparece na lista). A vaga é reaproveitada de uma execução para a outra: a foto
 * nova entra no lugar (sem nada a mais), e os arquivos ignorados, como as dependências, ficam.
 */
export class SlotService {
  constructor(
    private readonly git: GitProvider,
    private readonly folders: DocumentsProvider,
    private readonly records: RecordsRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(
    project: string,
    slot: number,
    commit: string,
  ): Promise<Result<SandboxRecord, AppError>> {
    const all = this.records.all();
    if (!all.ok) return all;
    const found = all.value.find(
      (record) =>
        record.kind === 'slot' && record.project === project && record.name === nameOf(slot),
    );
    if (found) {
      const moved = await this.git.checkout(found.path, commit);
      return moved.ok ? ok(found) : moved;
    }
    const token = this.clock.token();
    if (!token.ok) return token;
    const created = this.clock.now();
    if (!created.ok) return created;
    const base = slugify(project.split(/[\\/]/).filter(Boolean).at(-1) ?? '') || 'projeto';
    const id = `tests-${base}-${String(slot)}-${token.value.slice(0, 6)}`;
    const folder = this.folders.prepare(id);
    if (!folder.ok) return folder;
    const added = await this.git.addWorktree(project, folder.value, { from: commit, branch: null });
    if (!added.ok) {
      this.folders.remove(id);
      return added;
    }
    return this.records.put({
      id,
      project,
      name: nameOf(slot),
      path: folder.value,
      from: commit,
      branch: null,
      ports: {},
      open: null,
      prepared: false,
      created: created.value,
      kind: 'slot',
    });
  }
}
