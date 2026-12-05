import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { branchSchema } from '../../../../shared/schemas/project.schema';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { TranscriptsRepository } from '../../chats/repositories/transcripts.repository';
import type { RecordsRepository } from '../repositories/records.repository';

/** Branches que uma cópia de trabalho nunca toma o nome. */
const PROTECTED = new Set(['main', 'master']);

/**
 * Renomeia a branch de uma cópia de trabalho (um sandbox ou a cópia de uma tarefa), pelo caminho dela,
 * sem trocar de branch: no git, no registro do sandbox e em cada chat que trabalha nela (para as
 * instruções dos agentes da tarefa dizerem o nome novo). O nome precisa ser uma branch válida e não
 * pode ser a base da cópia, `main` nem `master`.
 */
export class RenameService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly git: GitProvider,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  async execute(path: string, name: string): Promise<Result<SandboxRecord, AppError>> {
    const all = this.records.all();
    if (!all.ok) return all;
    const record = all.value.find((candidate) => candidate.path === path);
    if (record === undefined || record.kind === 'slot')
      return fail({
        code: 'not-a-copy',
        message: `${path} não é a cópia de trabalho de um sandbox.`,
      });
    const valid = branchSchema.safeParse(name);
    const base = record.from.replace(/^origin\//, '');
    if (!valid.success || PROTECTED.has(name) || name === base)
      return fail({
        code: 'invalid-branch',
        message: `${name} não serve de nome: use uma branch válida que não seja a base (${base}), main nem master.`,
      });
    const renamed = await this.git.rename(path, name);
    if (!renamed.ok) return renamed;
    const saved = this.records.put({ ...record, branch: name });
    if (!saved.ok) return saved;
    this.relabel(path, name);
    return saved;
  }

  /** Os chats que trabalham na cópia passam a dizer o nome novo da branch. */
  private relabel(path: string, name: string): void {
    const archive = this.transcripts.list();
    if (!archive.ok) return;
    for (const chat of archive.value.chats)
      if (chat.worktree?.path === path)
        this.transcripts.save({ ...chat, worktree: { ...chat.worktree, branch: name } });
  }
}
