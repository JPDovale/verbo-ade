import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** A pergunta padrão de um teste: curta, sem ferramentas, com resposta conhecida. */
const PROBE = 'Responda apenas com a palavra: ok';

/** Testa a conta de verdade: uma pergunta de um turno ao agente, na pasta de trabalho dela. */
export class TestService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(input: {
    id: string;
    prompt?: string | undefined;
  }): Promise<Result<{ id: string; reply: string }, AppError>> {
    const account = this.accounts.execute(input.id);
    if (!account.ok) return account;
    const question = { prompt: input.prompt ?? PROBE, cwd: account.value.workspace };
    const reply = await this.runtimes
      .execute(account.value.connection.provider)
      .ask(account.value.environment, question);
    return reply.ok ? ok({ id: input.id, reply: reply.value }) : reply;
  }
}
