import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { PullDetails } from '../../../../shared/schemas/metrics.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';
import type { AccountsRepository } from '../../code-host/repositories/accounts.repository';

/** Por quanto tempo o que o GitHub disse de um PR vale (passar o mouse de novo não pergunta outra vez). */
const FRESH_MS = 60_000;
const PLACE = /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/pull\/([1-9]\d*)$/i;
const moment = z.iso.datetime();

const pullSchema = z.object({
  title: z.string(),
  state: z.enum(['open', 'closed']),
  draft: z.boolean().optional(),
  merged: z.boolean().optional(),
  merged_at: moment.nullable(),
  created_at: moment,
  user: z.object({ login: z.string() }).nullable(),
  head: z.object({ ref: z.string(), sha: z.string() }),
  base: z.object({ ref: z.string() }),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  changed_files: z.number().int().nonnegative(),
  commits: z.number().int().nonnegative(),
  comments: z.number().int().nonnegative(),
  review_comments: z.number().int().nonnegative(),
});
const runsSchema = z.object({
  check_runs: z.array(z.object({ status: z.string(), conclusion: z.string().nullable() })),
});
const reviewsSchema = z.array(
  z.object({ user: z.object({ login: z.string() }).nullable(), state: z.string() }),
);

type Run = z.infer<typeof runsSchema>['check_runs'][number];

/** Onde um check entra na conta: rodando, passou (ou neutro), pulado ou falhou (o resto). */
function bucketOf({ status, conclusion }: Run): keyof PullDetails['checks'] {
  if (status !== 'completed') return 'pending';
  if (conclusion === 'success' || conclusion === 'neutral') return 'passed';
  return conclusion === 'skipped' ? 'skipped' : 'failed';
}

/** Como os checks terminaram: os que passaram, os que falharam, os que rodam e os pulados. */
function checksOf(runs: readonly Run[]): PullDetails['checks'] {
  const checks = { passed: 0, failed: 0, pending: 0, skipped: 0 };
  for (const run of runs) checks[bucketOf(run)] += 1;
  return checks;
}

/** A revisão: vale a última opinião de cada revisor; um pedido de mudança pesa mais que uma aprovação. */
function reviewOf(reviews: z.infer<typeof reviewsSchema>): PullDetails['review'] {
  const latest = new Map<string, string>();
  for (const { user, state } of reviews) {
    if (state === 'APPROVED' || state === 'CHANGES_REQUESTED' || state === 'DISMISSED')
      latest.set(user?.login ?? '', state);
  }
  const states = new Set(latest.values());
  if (states.has('CHANGES_REQUESTED')) return 'changes-requested';
  if (states.has('APPROVED')) return 'approved';
  return reviews.some(({ state }) => state === 'COMMENTED') ? 'commented' : 'none';
}

/** O PR como o GitHub o vê agora, pela primeira conta conectada que tiver acesso a ele. */
export class DetailsService {
  private readonly seen = new Map<string, { readonly at: number; readonly details: PullDetails }>();

  constructor(
    private readonly github: CodeHostProvider,
    private readonly accounts: AccountsRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(url: string): Promise<Result<PullDetails, AppError>> {
    const [, repo, number] = PLACE.exec(url) ?? [];
    if (repo === undefined || number === undefined)
      return fail({ code: 'invalid-pull', message: `${url} não é o link de um PR do GitHub.` });
    const now = this.clock.now();
    if (!now.ok) return now;
    const instant = Date.parse(now.value);
    const known = this.seen.get(url);
    if (known !== undefined && instant - known.at < FRESH_MS) return ok(known.details);
    const asked = await this.ask(repo, number);
    if (asked.ok) this.seen.set(url, { at: instant, details: asked.value });
    return asked;
  }

  /** Pergunta a cada conta conectada, na ordem, até uma responder. */
  private async ask(repo: string, number: string): Promise<Result<PullDetails, AppError>> {
    const accounts = this.accounts.all();
    if (!accounts.ok) return accounts;
    for (const account of accounts.value) {
      const home = this.accounts.home(account.id);
      const details = home.ok ? await this.collect(home.value, repo, number) : undefined;
      if (details !== undefined) return ok(details);
    }
    return fail({
      code: 'github-unavailable',
      message: 'Nenhuma conta do GitHub conectada tem acesso a este PR.',
    });
  }

  /** O PR pela conta da pasta dada; os checks e as revisões, se não vierem, ficam zerados. */
  private async collect(
    home: string,
    repo: string,
    number: string,
  ): Promise<PullDetails | undefined> {
    const pull = await this.api(home, `repos/${repo}/pulls/${number}`, pullSchema);
    if (pull === undefined) return undefined;
    const [runs, reviews] = await Promise.all([
      this.api(home, `repos/${repo}/commits/${pull.head.sha}/check-runs?per_page=100`, runsSchema),
      this.api(home, `repos/${repo}/pulls/${number}/reviews?per_page=100`, reviewsSchema),
    ]);
    const merged = pull.merged === true || pull.merged_at !== null;
    return {
      title: pull.title,
      state: merged ? 'merged' : pull.state,
      draft: pull.draft === true,
      author: pull.user?.login ?? null,
      head: pull.head.ref,
      base: pull.base.ref,
      additions: pull.additions,
      deletions: pull.deletions,
      changedFiles: pull.changed_files,
      commits: pull.commits,
      comments: pull.comments + pull.review_comments,
      createdAt: pull.created_at,
      checks: checksOf(runs?.check_runs ?? []),
      review: reviewOf(reviews ?? []),
    };
  }

  /** Uma leitura da API pelo `gh`, conferida pelo formato esperado (nada, se falhar). */
  private async api<T>(home: string, path: string, schema: z.ZodType<T>): Promise<T | undefined> {
    const answer = await this.github.read(home, ['api', path]);
    if (!answer.ok) return undefined;
    try {
      const parsed = schema.safeParse(JSON.parse(answer.value));
      return parsed.success ? parsed.data : undefined;
    } catch {
      return undefined;
    }
  }
}
