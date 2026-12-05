import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** O que dizer de uma conta cujo harness a montagem não registrou. */
function unregistered(provider: string): string {
  return `Nenhum harness registrado tem o id ${provider}.`;
}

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
    const { provider } = account.value.connection;
    const harness = this.runtimes.execute(provider);
    if (!harness) return fail({ code: 'unknown-harness', message: unregistered(provider) });
    const reply = await harness.ask(account.value.environment, question);
    return reply.ok ? ok({ id: input.id, reply: reply.value }) : reply;
  }
}
