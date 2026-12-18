import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { AssignService } from './assign.service';
import type { OwnService } from './own.service';

/** A cópia da tarefa (nenhuma, `null`) e se ela acabou de nascer (aí ela já está na branch dela). */
export interface Workplace {
  readonly worktree: Worktree | null;
  readonly fresh: boolean;
}

/**
 * Onde trabalha a tarefa que um chat delega. A que o chat da pessoa delega num projeto ganha sempre
 * uma cópia nova, saída da base do projeto, com o nome que ela dá à tarefa (sem ele, nada é criado e
 * volta pedindo o nome), mesmo com o chat numa worktree (a que ele abriu, ou a que criou para
 * iterar): cada delegação, uma cópia e uma branch. A que um agente da linha delega fica na cópia em
 * que ele já trabalha (a dele, ou a que ele criou para iterar). Fora de um projeto, ou de um agente
 * sem cópia, em nenhuma.
 */
export class WorkplaceService {
  constructor(
    private readonly assign: AssignService,
    private readonly own: OwnService,
  ) {}

  async execute(chat: Chat, name?: string): Promise<Result<Workplace, AppError>> {
    if (chat.parent !== undefined) return this.inherited(chat);
    if (chat.project === undefined) return ok({ worktree: null, fresh: false });
    const named = name?.trim() ?? '';
    if (named.length < 3)
      return fail({
        code: 'unnamed-task',
        message:
          'A tarefa ganha uma cópia de trabalho nova e precisa de um nome: chame de novo com `name`, o que ela entrega em poucas palavras (ex.: "revogar chaves de API"). Ele vira a branch verbo/<nome>.',
      });
    const copy = await this.assign.execute(chat.project, named, 'synchronized');
    return copy.ok ? ok({ worktree: copy.value, fresh: true }) : copy;
  }

  /** A cópia em que o agente da linha já trabalha: a dele, senão a que ele criou; ou nenhuma. */
  private inherited(chat: Chat): Result<Workplace, AppError> {
    if (chat.worktree !== undefined) return ok({ worktree: chat.worktree, fresh: false });
    const created = this.own.execute(chat.id);
    return created.ok ? ok({ worktree: created.value, fresh: false }) : created;
  }
}
