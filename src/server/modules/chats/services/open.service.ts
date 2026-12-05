import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Chat, WorktreeChoice } from '../../../../shared/schemas/chat.schema';
import { unfit } from '../../../../shared/schemas/harness.schema';
import type { RuntimeService } from '../../connections/services/runtime.service';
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
 * worktree, para um chat que não nasceria não deixar uma para trás. O runtime escolhido tem de servir
 * ao harness dele, entre os registrados.
 */
export class OpenService {
  constructor(
    private readonly lineups: LineupService,
    private readonly pick: PickService,
    private readonly create: CreateService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute({ worktree: choice, ...opening }: Request): Promise<Result<Chat, AppError>> {
    const wrong = unfit(this.runtimes.descriptors, opening.runtime);
    if (wrong !== undefined) return fail({ code: 'runtime-invalid', message: wrong });
    if (choice === undefined) return await this.create.execute(opening);
    if (opening.project === undefined)
      return fail({
        code: 'no-project',
        message: 'Só um chat de um projeto trabalha numa worktree.',
      });
    const lineup = await this.lineups.execute(opening);
    if (!lineup.ok) return lineup;
    const worktree = await this.pick.execute(opening.project, choice);
    if (!worktree.ok) return worktree;
    return await this.create.execute({ ...opening, worktree: worktree.value });
  }
}
