import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';
import type { AccountsRepository } from '../repositories/accounts.repository';

/** Por quanto tempo o que a hospedagem disse do PR de uma branch vale (abrir de novo não pergunta outra vez). */
const FRESH_MS = 30_000;

/**
 * O pull request da branch de uma pasta, lido agora: o repositório do `origin` dela e o PR mais novo
 * da branch em que ela está, pela primeira conta conectada que o vê (`null`: fora da hospedagem, sem
 * PR ou sem conta que o veja). Nada fica gravado: só a última leitura, por um instante.
 */
export class BranchPullService {
  private readonly seen = new Map<
    string,
    { readonly at: number; readonly pull: ChatPull | null }
  >();

  constructor(
    private readonly host: CodeHostProvider,
    private readonly accounts: AccountsRepository,
    private readonly clock: ClockProvider,
  ) {}

  /** O PR da pasta; `branch` vale quando o git não diz em que branch ela está. */
  async execute(folder: string, branch: string): Promise<Result<ChatPull | null, AppError>> {
    const checkout = await this.host.checkout(folder);
    if (!checkout.ok) return ok(null);
    const repository = this.host.repository(checkout.value.origin);
    if (!repository.ok) return ok(null);
    const head = checkout.value.branch ?? branch;
    const now = this.clock.now();
    if (!now.ok) return now;
    const instant = Date.parse(now.value);
    const key = `${repository.value}#${head}`;
    const known = this.seen.get(key);
    if (known !== undefined && instant - known.at < FRESH_MS) return ok(known.pull);
    const pull = await this.ask(repository.value, head);
    this.seen.set(key, { at: instant, pull });
    return ok(pull);
  }

  /** Pergunta a cada conta conectada, na ordem, até uma ver o PR (nenhuma: sem PR). */
  private async ask(repository: string, branch: string): Promise<ChatPull | null> {
    const accounts = this.accounts.all();
    if (!accounts.ok) return null;
    for (const account of accounts.value) {
      const home = this.accounts.home(account.id);
      if (!home.ok) continue;
      const pull = await this.host.pullOf(home.value, repository, branch);
      if (pull.ok && pull.value !== null) return pull.value;
    }
    return null;
  }
}
