import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type {
  CodeHostProvider,
  PullChanges,
} from '../../../shared/providers/code-host/code-host.provider';
import type { AccountsRepository } from '../repositories/accounts.repository';
import type { PullsRepository } from '../repositories/pulls.repository';

/** Quanto a consulta espera juntando os pedidos que chegam (as linhas da barra aparecem juntas). */
const GATHER_MS = 250;
/** Quantas branches vão em cada consulta agrupada. */
const LOT = 50;
/** As falhas que passam à conta seguinte: sem orçamento nesta, ou ela não vê o repositório. */
const NEXT = new Set(['quota-low', 'rate-limited', 'not-found']);

/**
 * O pull request da branch de uma pasta: o repositório do `origin` dela e o PR mais novo da branch
 * em que ela está, pela primeira conta conectada com resposta definitiva (`null`: fora da
 * hospedagem, sem PR ou sem conta). Responde sempre do que já se sabe (o `PullsRepository`) e só
 * consulta a hospedagem quando a branch venceu, pelo estado do PR dela, ou quando o detector de
 * mudanças do repositório tem de olhar (a cada 3 minutos, enquanto alguém pede): os pedidos que
 * chegam juntos viram uma consulta agrupada, e os da mesma branch esperam a mesma resposta. Uma
 * falha deixa a resposta anterior.
 */
export class BranchPullService {
  constructor(
    private readonly host: CodeHostProvider,
    private readonly accounts: AccountsRepository,
    private readonly clock: ClockProvider,
    private readonly pulls: PullsRepository,
  ) {}

  /** O PR da pasta; `branch` vale quando o git não diz em que branch ela está. */
  async execute(folder: string, branch: string): Promise<Result<ChatPull | null, AppError>> {
    const checkout = await this.host.checkout(folder);
    if (!checkout.ok) return ok(null);
    const repository = this.host.repository(checkout.value.origin);
    if (!repository.ok) return ok(null);
    const head = checkout.value.branch ?? branch;
    const homes = this.homes();
    if (homes.length === 0) return ok(null);
    const now = this.instant();
    if (!now.ok) return now;
    const known = this.pulls.ask(repository.value, head, now.value);
    if (!this.pulls.needs(repository.value, head, now.value)) return ok(known ?? null);
    const consulted = await this.consulted(repository.value, head, homes);
    if (!consulted.ok) return consulted;
    return ok(this.pulls.answer(repository.value, head) ?? null);
  }

  /** Espera a consulta em andamento no repositório e, se a branch ainda precisa, faz outra. */
  private async consulted(
    repository: string,
    branch: string,
    homes: readonly string[],
  ): Promise<Result<true, AppError>> {
    for (let running = this.pulls.running(repository); running !== undefined;) {
      await running;
      running = this.pulls.running(repository);
    }
    const now = this.instant();
    if (!now.ok) return now;
    if (!this.pulls.needs(repository, branch, now.value)) return ok(true);
    await this.pulls.run(repository, this.consult(repository, homes));
    return ok(true);
  }

  /** Uma consulta: junta os pedidos, olha o detector se é a hora dele e lê o que venceu, em lotes. */
  private async consult(repository: string, homes: readonly string[]): Promise<void> {
    await this.host.pause(GATHER_MS);
    const now = this.instant();
    if (!now.ok) return;
    if (this.pulls.stale(repository, now.value))
      this.pulls.detected(repository, await this.detect(repository, homes), now.value);
    const due = this.pulls.due(repository, now.value);
    for (let start = 0; start < due.length; start += LOT) {
      const lot = due.slice(start, start + LOT);
      const read = await this.lot(repository, lot, homes);
      for (const branch of lot) {
        const pull = read.ok ? read.value.get(branch) : undefined;
        if (pull === undefined) this.pulls.failed(repository, branch, now.value);
        else this.pulls.answered(repository, branch, pull, now.value);
      }
    }
  }

  /** O detector, pela primeira conta que responde (`null`: nenhuma). */
  private async detect(repository: string, homes: readonly string[]): Promise<PullChanges | null> {
    for (const home of homes) {
      const changes = await this.host.changes(home, repository);
      if (changes.ok) return changes.value;
      if (!NEXT.has(changes.error.code)) return null;
    }
    return null;
  }

  /** Um lote, pela primeira conta com resposta definitiva. */
  private async lot(
    repository: string,
    lot: readonly string[],
    homes: readonly string[],
  ): Promise<Result<ReadonlyMap<string, ChatPull | null>, AppError>> {
    for (const home of homes) {
      const read = await this.host.pullsOf(home, repository, lot);
      if (read.ok || !NEXT.has(read.error.code)) return read;
    }
    return fail({
      code: 'no-account',
      message: `Nenhuma conta do ${this.host.descriptor.label} respondeu por ${repository}.`,
    });
  }

  /** As pastas das contas conectadas, na ordem. */
  private homes(): string[] {
    const accounts = this.accounts.all();
    if (!accounts.ok) return [];
    return accounts.value.flatMap((account) => {
      const home = this.accounts.home(account.id);
      return home.ok ? [home.value] : [];
    });
  }

  private instant(): Result<number, AppError> {
    const now = this.clock.now();
    return now.ok ? ok(Date.parse(now.value)) : now;
  }
}
