import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Chat, SandboxChoice } from '../../../../shared/schemas/chat.schema';
import type { PickService } from '../../sandboxes/services/pick.service';
import type { CreateService } from './create.service';
import type { Lineup, LineupService } from './lineup.service';

/** O chat novo da pessoa: como ele roda, o projeto e, nele, o sandbox escolhido. */
export type Request = Lineup & {
  readonly project?: string | undefined;
  readonly sandbox?: SandboxChoice | undefined;
};

/**
 * Abre um chat da pessoa: sem sandbox, ele trabalha no projeto (ou fora dele); com um, a cópia é
 * escolhida (ou criada) antes e fica no chat para sempre. A conta é conferida antes de criar a
 * cópia, para um chat que não nasceria não deixar uma cópia para trás.
 */
export class OpenService {
  constructor(
    private readonly lineups: LineupService,
    private readonly pick: PickService,
    private readonly create: CreateService,
  ) {}

  execute({ sandbox, ...opening }: Request): Result<Chat, AppError> {
    if (sandbox === undefined) return this.create.execute(opening);
    if (opening.project === undefined)
      return fail({
        code: 'no-project',
        message: 'Só um chat de um projeto trabalha num sandbox.',
      });
    const lineup = this.lineups.execute(opening);
    if (!lineup.ok) return lineup;
    const worktree = this.pick.execute(opening.project, sandbox);
    if (!worktree.ok) return worktree;
    return this.create.execute({ ...opening, worktree: worktree.value });
  }
}
