import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { Account, AccountService } from '../../connections/services/account.service';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Retarget, RetargetService } from './retarget.service';

/** Um chat pronto para rodar: ele e a conta que ele usa nesta máquina. */
export interface Target {
  readonly chat: Chat;
  readonly account: Account;
}

/** O chat e a conta dele: a conta precisa existir e ser do mesmo provedor do chat. */
export class ResolveService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly accounts: AccountService,
    private readonly retarget: RetargetService,
  ) {}

  /** Com uma troca (outro runtime, outra conta), o chat passa a rodar assim antes de ser resolvido. */
  execute(id: string, change?: Omit<Retarget, 'id'>): Result<Target, AppError> {
    if (change !== undefined) {
      const moved = this.retarget.execute({ id, ...change });
      if (!moved.ok) return moved;
    }
    const chat = this.transcripts.read(id);
    if (!chat.ok) return chat;
    const connection = this.links.find(id);
    if (!connection.ok) return connection;
    if (connection.value === null)
      return fail({
        code: 'unlinked',
        message: `O chat ${id} não tem conta nesta máquina: escolha uma conta do ${chat.value.runtime.provider}.`,
      });
    const account = this.accounts.execute(connection.value);
    if (!account.ok) return account;
    if (account.value.connection.provider !== chat.value.runtime.provider)
      return fail({
        code: 'provider-mismatch',
        message: `O chat ${id} é do ${chat.value.runtime.provider}, mas a conta ${connection.value} é do ${account.value.connection.provider}.`,
      });
    return ok({ chat: chat.value, account: account.value });
  }
}
