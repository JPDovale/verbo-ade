import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Chat, WorktreeChoice } from '../../../../shared/schemas/chat.schema';
import type { PickService } from '../../sandboxes/services/pick.service';
import type { CreateService } from './create.service';
import type { Lineup, LineupService } from './lineup.service';

/** O chat novo da pessoa: como ele roda, o projeto e, nele, a worktree escolhida. */
export type Request = Lineup & {
  readonly project?: string | undefined;
  readonly worktree?: WorktreeChoice | undefined;
};

/**
 * Abre um chat da pessoa: sem worktree, ele trabalha no projeto (ou fora dele); com uma, ela é
 * escolhida (ou criada) antes e fica no chat para sempre. A conta é conferida antes de criar a
 * worktree, para um chat que não nasceria não deixar uma para trás.
 */
export class OpenService {
  constructor(
    private readonly lineups: LineupService,
    private readonly pick: PickService,
    private readonly create: CreateService,
  ) {}

  async execute({ worktree: choice, ...opening }: Request): Promise<Result<Chat, AppError>> {
    if (choice === undefined) return this.create.execute(opening);
    if (opening.project === undefined)
      return fail({
        code: 'no-project',
        message: 'Só um chat de um projeto trabalha numa worktree.',
      });
    const lineup = this.lineups.execute(opening);
    if (!lineup.ok) return lineup;
    const worktree = await this.pick.execute(opening.project, choice);
    if (!worktree.ok) return worktree;
    return this.create.execute({ ...opening, worktree: worktree.value });
  }
}
