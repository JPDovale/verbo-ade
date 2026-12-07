import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { CodeHostAccount } from '../../../../shared/schemas/code-host.schema';
import type { TriggerRun } from '../../../../shared/schemas/trigger.schema';
import type {
  CodeHostProvider,
  OpenPull,
} from '../../../shared/providers/code-host/code-host.provider';
import type { ReadPort } from '../../chats/public.port';
import type { AccountsPort } from '../../code-host/public.port';
import type { RunsService } from './runs.service';

/** A vez de um pull request: ele, o repositório (`dono/nome`) e o login da conta que o revisa. */
export interface Turn {
  readonly pull: OpenPull;
  readonly repository: string;
  readonly login: string;
}

/** O gatilho da fila: o projeto, o slug, as contas que revisam e as branches de destino (sem: todas). */
export interface Queued {
  readonly project: string;
  readonly slug: string;
  readonly reviewers: readonly string[];
  readonly bases?: readonly string[] | undefined;
}

/**
 * O pull request da vez num projeto, visto pela conta da hospedagem desta máquina que está entre as
 * que revisam (o login, sem diferença de maiúsculas): o mais antigo aberto no repositório do
 * `origin` (rascunho também: os da fábrica abrem assim) cujo commit da ponta nenhuma execução do gatilho revisou ainda. Um
 * que ficou esperando uma pessoa não segura a fila: a conversa dele segue aberta, e o seguinte é a
 * vez. Revisado conta o commit que a execução guardou e o que a conversa dela tem agora (o que o
 * próprio agente mandou para a branch). À mão (`manual`), sem nenhum pendente, a vez é a do mais
 * antigo aberto, para revisar de novo. Com `bases`, os que vão para outra branch nem entram na fila.
 * `null` sem nenhum.
 */
export class QueueService {
  constructor(
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
    private readonly runs: RunsService,
    private readonly chats: ReadPort,
  ) {}

  async execute(queued: Queued, manual = false): Promise<Result<Turn | null, AppError>> {
    const account = this.reviewer(queued.reviewers);
    if (!account.ok) return account;
    const done = this.runs.execute(queued.project, queued.slug);
    if (!done.ok) return done;
    const open = await this.open(queued.project, account.value.id);
    if (!open.ok) return open;
    const { repository } = open.value;
    const pulls = open.value.pulls.filter(
      (pull) => queued.bases === undefined || queued.bases.includes(pull.base),
    );
    const commits = this.reviewed(done.value.runs);
    const pending = pulls.find((pull) => !commits.has(keyOf(pull)));
    const pull = pending ?? (manual ? pulls[0] : undefined);
    if (pull === undefined) return ok(null);
    return ok({ pull, repository, login: account.value.login });
  }

  /** Os pull requests abertos no repositório do `origin` do projeto, lidos com a conta dada. */
  private async open(
    project: string,
    account: string,
  ): Promise<Result<{ repository: string; pulls: readonly OpenPull[] }, AppError>> {
    const home = this.accounts.home(account);
    if (!home.ok) return home;
    const checkout = await this.host.checkout(project);
    if (!checkout.ok) return checkout;
    const repository = this.host.repository(checkout.value.origin);
    if (!repository.ok) return repository;
    const pulls = await this.host.pulls(home.value, repository.value);
    return pulls.ok ? ok({ repository: repository.value, pulls: pulls.value }) : pulls;
  }

  /**
   * Os commits já revisados de cada pull request: o da execução e o que a conversa dela tem agora. Uma
   * execução que nem começou (a cópia ou o chat falharam) conta só até outra do gatilho começar depois
   * dela: enquanto o problema dura, ela não se repete a cada olhada; resolvido, o pull request volta à fila.
   */
  private reviewed(runs: readonly TriggerRun[]): Set<string> {
    const started = runs.filter((run) => run.chat !== null).map((run) => run.at);
    const latest = started.reduce((newest, at) => (at > newest ? at : newest), '');
    return new Set(
      runs.flatMap((run) => {
        if (run.pull === undefined) return [];
        if (run.chat === null && run.at < latest) return [];
        const recorded = `${String(run.pull.number)}@${run.pull.commit}`;
        const chat = run.chat === null ? null : this.chats.read(run.chat);
        const now = chat?.ok === true ? chat.value.review?.commit : undefined;
        return now === undefined ? [recorded] : [recorded, `${String(run.pull.number)}@${now}`];
      }),
    );
  }

  /** A conta desta máquina que revisa (sem uma, a fila não anda aqui). */
  private reviewer(reviewers: readonly string[]): Result<CodeHostAccount, AppError> {
    const all = this.accounts.all();
    if (!all.ok) return all;
    const wanted = new Set(reviewers.map((login) => login.toLowerCase()));
    const found = all.value.find((account) => wanted.has(account.login.toLowerCase()));
    if (found !== undefined) return ok(found);
    return fail({
      code: 'no-reviewer',
      message: `Nenhuma conta do ${this.host.descriptor.label} desta máquina revisa este projeto: conecte uma de ${reviewers.join(', ')}.`,
    });
  }
}

/** A chave de um pull request num commit. */
function keyOf(pull: OpenPull): string {
  return `${String(pull.number)}@${pull.commit}`;
}
