import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { PULL_OBSERVATION_MS, type PullEvent } from '../../../../shared/schemas/metrics.schema';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';
import type { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RecordsRepository } from '../repositories/records.repository';

const FIX_VERBS = 'fix(?:es|ed)?|corrige|hotfix';
const PULL = /^https:\/\/github\.com\/([\w-]+\/(?!\.{1,2}\/)[\w.-]+)\/pull\/([1-9]\d*)$/i;
const time = z.iso.datetime();
const sha = z.string().regex(/^[a-f0-9]{40}$/i);
const pullSchema = z.object({
  merged_at: time.nullable(),
  merge_commit_sha: sha.nullable(),
  base: z.object({ ref: z.string().min(1) }),
  title: z.string(),
  body: z.string().nullable(),
});
const timelineSchema = z.array(
  z.array(
    z.object({
      event: z.string(),
      created_at: time.nullish(),
      source: z
        .object({
          issue: z.object({ html_url: z.string(), pull_request: z.unknown().optional() }).nullish(),
        })
        .nullish(),
    }),
  ),
);
const commitsSchema = z.array(
  z.array(
    z.object({
      sha,
      commit: z.object({ message: z.string(), committer: z.object({ date: time }) }),
    }),
  ),
);
type Pull = z.infer<typeof pullSchema>;
type Timeline = z.infer<typeof timelineSchema>[number];
type Place = {
  readonly project: string;
  readonly url: string;
  readonly repo: string;
  readonly number: string;
  readonly observed: boolean;
};

function mentions(titleAndBody: string, place: Place, verb: string): boolean {
  const refs = new RegExp(
    `\\b(?:${verb})[ \\t]+(?:PR[ \\t]+)?(?:https://github\\.com/[\\w.-]+/[\\w.-]+/pull/[1-9]\\d*|(?:[\\w.-]+/[\\w.-]+)?#[1-9]\\d*)`,
    'gi',
  );
  return [...titleAndBody.matchAll(refs)].some(([match]) => {
    const ref = match.toLowerCase().split(/\s+/).at(-1);
    return (
      ref === `#${place.number}` || ref === `${place.repo}#${place.number}` || ref === place.url
    );
  });
}

/** Traz fatos do PR para o Git do projeto. As contas e os textos consultados ficam na máquina. */
export class SyncService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly github: CodeHostProvider,
    private readonly accounts: AccountsRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(
    project: string,
    force = false,
    linked: readonly string[] = [],
  ): Promise<Result<{ checked: number; unavailable: string[] }, AppError>> {
    const runs = this.records.runs(project);
    if (!runs.ok) return runs;
    const homes = this.homes();
    if (!homes.ok) return homes;
    const now = this.clock.now();
    if (!now.ok) return now;
    const urls = new Set(
      [...linked, ...runs.value.flatMap((run) => run.pullRequests.map((pull) => pull.url))].map(
        (url) => url.toLowerCase(),
      ),
    );
    const unavailable: string[] = [];
    let checked = 0;
    for (const url of urls) {
      const place = this.target(project, url, force);
      if (!place.ok) return place;
      if (place.value === null) continue;
      if (await this.check(place.value, homes.value, now.value)) checked += 1;
      else unavailable.push(url);
    }
    return ok({ checked, unavailable });
  }

  private homes(): Result<string[], AppError> {
    const accounts = this.accounts.all();
    if (!accounts.ok) return accounts;
    return ok(
      accounts.value.flatMap((account) => {
        const home = this.accounts.home(account.id);
        return home.ok ? [home.value] : [];
      }),
    );
  }

  private target(project: string, url: string, force: boolean): Result<Place | null, AppError> {
    const events = this.records.events(project, url);
    if (!events.ok) return events;
    const observed = events.value.some((event) => event.kind === 'observed');
    if (!force && observed) return ok(null);
    const [, repo, number] = PULL.exec(url) ?? [];
    if (repo === undefined || number === undefined) return ok(null);
    return ok({ project, url, repo, number, observed });
  }

  private async check(place: Place, homes: readonly string[], now: string): Promise<boolean> {
    for (const home of homes) {
      const refreshed = await this.collect(place, home, now);
      if (refreshed) return true;
    }
    return false;
  }

  private async collect(place: Place, home: string, now: string): Promise<boolean> {
    const target = `repos/${place.repo}`;
    const pull = await this.read(home, [`${target}/pulls/${place.number}`], pullSchema);
    if (!pull.ok) return false;
    const mergedAt = pull.value.merged_at;
    if (mergedAt && !this.keep(place, 'merged', mergedAt, place.url)) return false;
    const timeline = await this.read(
      home,
      ['--paginate', '--slurp', `${target}/issues/${place.number}/timeline?per_page=100`],
      timelineSchema,
    );
    if (!timeline.ok) return false;
    const events = timeline.value.flat();
    if (!this.lifecycle(place, events)) return false;
    if (mergedAt === null) return true;
    return this.observe(place, home, { ...pull.value, merged_at: mergedAt }, { now, events });
  }

  private lifecycle(place: Place, events: Timeline): boolean {
    for (const { event, created_at: at } of events) {
      if (
        at &&
        (event === 'closed' || event === 'reopened') &&
        !this.keep(place, event, at, place.url)
      )
        return false;
    }
    return true;
  }

  private async observe(
    place: Place,
    home: string,
    pull: Pull & { merged_at: string },
    observation: { now: string; events: Timeline },
  ): Promise<boolean> {
    const { events, now } = observation;
    const links = events.flatMap((event) => {
      const issue = event.source?.issue;
      return event.event === 'cross-referenced' && issue?.pull_request
        ? [issue.html_url.toLowerCase()]
        : [];
    });
    const found = await this.linked(place, home, pull, [...new Set(links)]);
    const commits = await this.reverts(place, home, pull, pull.merged_at);
    if (!found || !commits) return false;
    const cutoff = Date.parse(pull.merged_at) + PULL_OBSERVATION_MS;
    return (
      place.observed || Date.parse(now) < cutoff || this.keep(place, 'observed', now, place.url)
    );
  }

  private async linked(
    place: Place,
    home: string,
    original: Pull,
    urls: readonly string[],
  ): Promise<boolean> {
    for (const url of urls) {
      const [, repo, number] = PULL.exec(url) ?? [];
      if (repo !== place.repo || number === undefined || number === place.number) continue;
      const candidate = await this.read(home, [`repos/${repo}/pulls/${number}`], pullSchema);
      if (!candidate.ok) return false;
      if (!this.followup(place, original, candidate.value, url)) return false;
    }
    return true;
  }

  private followup(place: Place, original: Pull, candidate: Pull, url: string): boolean {
    const { merged_at: at, base, title, body } = candidate;
    if (
      !at ||
      Date.parse(at) <= Date.parse(original.merged_at ?? '') ||
      base.ref !== original.base.ref
    )
      return true;
    const kind = this.kindOf(`${title}\n${body ?? ''}`, title, place);
    return kind === undefined || this.keep(place, kind, at, url);
  }

  private kindOf(text: string, title: string, place: Place): PullEvent['kind'] | undefined {
    if (mentions(text, place, 'revert(?:s|ed|e)?')) return 'reverted';
    if (mentions(text, place, FIX_VERBS)) return 'fixed';
    if (/\b(?:fix|hotfix|bugfix|bug|corrige)\b/i.test(title)) return 'suspected-fix';
    return undefined;
  }

  private async reverts(
    place: Place,
    home: string,
    pull: Pull,
    mergedAt: string,
  ): Promise<boolean> {
    if (pull.merge_commit_sha === null) return false;
    const query = `sha=${encodeURIComponent(pull.base.ref)}&since=${encodeURIComponent(mergedAt)}&per_page=100`;
    const commits = await this.read(
      home,
      ['--paginate', '--slurp', `repos/${place.repo}/commits?${query}`],
      commitsSchema,
    );
    if (!commits.ok) return false;
    const reference = `this reverts commit ${pull.merge_commit_sha.toLowerCase()}`;
    return commits.value.flat().every(({ sha: commit, commit: data }) => {
      const evidence = `https://github.com/${place.repo}/commit/${commit.toLowerCase()}`;
      const at = data.committer.date;
      if (Date.parse(at) <= Date.parse(mergedAt)) return true;
      if (data.message.toLowerCase().includes(reference))
        return this.keep(place, 'reverted', at, evidence);
      return !mentions(data.message, place, FIX_VERBS) || this.keep(place, 'fixed', at, evidence);
    });
  }

  private keep(place: Place, kind: PullEvent['kind'], at: string, evidence: string): boolean {
    return this.records.append(place.project, {
      version: 1,
      pullRequest: place.url,
      kind,
      at,
      evidence,
    }).ok;
  }

  private async read<T>(
    home: string,
    args: readonly string[],
    schema: z.ZodType<T>,
  ): Promise<Result<T, AppError>> {
    const read = await this.github.read(home, ['api', ...args]);
    if (!read.ok) return read;
    try {
      const parsed = schema.safeParse(JSON.parse(read.value));
      if (parsed.success) return ok(parsed.data);
    } catch {
      return fail({ code: 'invalid-github', message: 'GitHub devolveu JSON inválido.' });
    }
    return fail({ code: 'invalid-github', message: 'Resposta inesperada do GitHub.' });
  }
}
