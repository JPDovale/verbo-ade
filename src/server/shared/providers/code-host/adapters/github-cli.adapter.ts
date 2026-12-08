import {
  isolatedEnv,
  type CommandOutput,
  type CommandRunner,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { CodeHost } from '../../../../../shared/schemas/code-host.schema';
import {
  chatPullSchema,
  type ChatPull,
  type PullDetails,
} from '../../../../../shared/schemas/pull.schema';
import {
  CodeHostProvider,
  type Check,
  type Checkout,
  type DeviceLogin,
  type PullRequest,
  type OpenedPullRequest,
  type OpenPull,
  type Merge,
  type Review,
  type Reader,
} from '../code-host.provider';

/** Como o adapter roda o `gh`: quem roda programas, o ambiente do app e o binário. */
export interface GithubCliOptions {
  readonly runner: CommandRunner;
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  /** O `gh` a rodar (sem ele, o do PATH). */
  readonly binary?: string;
  /** O `git` a rodar (sem ele, o do PATH). */
  readonly git?: string;
  /** Como esperar entre uma olhada nos checks e outra (sem ele, o relógio de verdade). */
  readonly pause?: (ms: number) => Promise<void>;
}

/**
 * O GitHub como a interface o mostra: o id nomeia o `github.yaml` e as pastas `github/<conta>` da
 * pasta privada (os de sempre) e o começo do id de cada conta nova (`github-…`).
 */
const GITHUB: CodeHost = {
  id: 'github',
  label: 'GitHub',
  mcp: 'https://api.githubcopilot.com/mcp/',
};

/** A ferramenta de leitura dos agentes: o `gh`, com o nome que eles já conhecem. */
const READER: Reader = {
  tool: 'github',
  program: 'gh',
  accepts:
    'gh pr (view, list, diff, checks, status), gh issue (view, list, status), gh run (view, list), gh workflow (view, list), gh release (view, list), gh repo view, gh search e gh api (só GET)',
};

/**
 * Os comandos do `gh` que só leem: o comando e os subcomandos aceitos (`null`: todos, como a busca).
 * A `api` só lê também: sem método, campos ou corpo (fica no GET).
 */
const READ_ONLY: Readonly<Record<string, ReadonlySet<string> | null>> = {
  pr: new Set(['view', 'list', 'diff', 'checks', 'status']),
  issue: new Set(['view', 'list', 'status']),
  run: new Set(['view', 'list']),
  workflow: new Set(['view', 'list']),
  release: new Set(['view', 'list']),
  repo: new Set(['view']),
  search: null,
  api: null,
};

/** Os comandos que recebem o repositório por `--repo`. */
const SCOPED = new Set(['pr', 'issue', 'run', 'workflow', 'release']);

/** As opções da `api` que mudariam alguma coisa (um método, campos, um corpo). */
const WRITES = /^(?:-X|--method|-f|-F|--field|--raw-field|--input)(?:=|$)|^-[XfF]./;

/** Por que um comando de leitura é recusado (`null`: ele só lê). */
function refusalOf(args: readonly string[]): string | null {
  const [command, sub] = args;
  if (command === undefined || !(command in READ_ONLY))
    return `O comando gh ${command ?? ''} não está entre os de leitura: ${Object.keys(READ_ONLY).join(', ')}.`;
  const allowed = READ_ONLY[command];
  if (allowed && (sub === undefined || !allowed.has(sub)))
    return `gh ${command} só aceita, aqui, ${[...allowed].join(', ')}.`;
  if (command === 'api' && args.some((arg) => WRITES.test(arg)))
    return 'A api do gh, aqui, só lê: sem método, campos (-f, -F) ou corpo.';
  return null;
}

/** Os argumentos com o repositório da pasta, quando o comando o recebe e não diz outro. */
function scoped(args: readonly string[], repository: string): string[] {
  const [command] = args;
  const named = args.some((arg) => arg === '-R' || arg.startsWith('--repo'));
  if (command !== undefined && SCOPED.has(command) && !named)
    return [...args, '--repo', repository];
  if (command === 'repo' && args.length === 2) return [...args, repository];
  return [...args];
}

/** Os campos dos checks que o adapter pede ao `gh`. */
const CHECK_FIELDS = 'name,workflow,bucket,link';

const BUCKETS = new Set(['pass', 'fail', 'pending', 'skipping', 'cancel']);

/** Os checks que o `gh` escreveu em JSON (os que não têm a forma esperada ficam de fora). */
function checksOf(stdout: string): Check[] | undefined {
  try {
    const parsed: unknown = JSON.parse(stdout);
    if (!Array.isArray(parsed)) return undefined;
    return parsed.flatMap((item: Record<string, unknown>) =>
      typeof item.name === 'string' && typeof item.bucket === 'string' && BUCKETS.has(item.bucket)
        ? [
            {
              name: item.name,
              workflow: typeof item.workflow === 'string' ? item.workflow : '',
              bucket: item.bucket as Check['bucket'],
              link: typeof item.link === 'string' ? item.link : '',
            },
          ]
        : [],
    );
  } catch {
    return undefined;
  }
}

/** Os campos dos pull requests abertos que o adapter pede ao `gh`. */
const PULL_FIELDS =
  'number,title,url,isDraft,createdAt,headRefName,baseRefName,headRefOid,isCrossRepository';
/** Quantos pull requests abertos o adapter lê (a fila nunca chega perto disso). */
const PULL_LIMIT = '200';

/** Um item da lista do `gh` com a forma esperada (os outros ficam de fora). */
function pullOf(item: Record<string, unknown>): OpenPull[] {
  const { number, title, url, isDraft, createdAt, headRefName, baseRefName, headRefOid } = item;
  if (typeof number !== 'number' || typeof headRefOid !== 'string') return [];
  if (typeof createdAt !== 'string' || typeof headRefName !== 'string') return [];
  return [
    {
      number,
      title: typeof title === 'string' ? title : '',
      url: typeof url === 'string' ? url : '',
      draft: isDraft === true,
      created: createdAt,
      branch: headRefName,
      base: typeof baseRefName === 'string' ? baseRefName : '',
      commit: headRefOid,
      ref: `refs/pull/${String(number)}/head`,
      fork: item['isCrossRepository'] === true,
    },
  ];
}

/** Os pull requests que o `gh` escreveu em JSON, do mais antigo para o mais novo. */
function pullsOf(stdout: string): OpenPull[] | undefined {
  try {
    const parsed: unknown = JSON.parse(stdout);
    if (!Array.isArray(parsed)) return undefined;
    const pulls = parsed.flatMap((item: Record<string, unknown>) => pullOf(item));
    return pulls.toSorted((a, b) => a.created.localeCompare(b.created) || a.number - b.number);
  } catch {
    return undefined;
  }
}

/** O que o adapter pede ao `gh pr view` para dizer como um PR está. */
const VIEW_FIELDS = [
  'url',
  'title',
  'state',
  'isDraft',
  'author',
  'headRefName',
  'baseRefName',
  'additions',
  'deletions',
  'changedFiles',
  'commits',
  'comments',
  'createdAt',
  'statusCheckRollup',
  'reviewDecision',
  'latestReviews',
].join(',');

/** O que o `gh` diz quando a branch não tem PR. */
const NO_PULL = /no pull requests found/i;

type Rollup = { status?: unknown; conclusion?: unknown; state?: unknown };

/** Onde um check (um CheckRun ou um status de commit) entra na conta. */
function bucketOf({ status, conclusion, state }: Rollup): keyof PullDetails['checks'] {
  const finished = status === 'COMPLETED' ? conclusion : 'PENDING';
  const done = typeof state === 'string' ? state : finished;
  if (done === 'PENDING' || done === 'EXPECTED' || done === null || done === undefined)
    return 'pending';
  if (done === 'SUCCESS' || done === 'NEUTRAL') return 'passed';
  return done === 'SKIPPED' ? 'skipped' : 'failed';
}

/** A revisão: a decisão do GitHub, ou só comentários quando ninguém decidiu. */
function reviewOf(decision: unknown, latest: unknown): PullDetails['review'] {
  if (decision === 'APPROVED') return 'approved';
  if (decision === 'CHANGES_REQUESTED') return 'changes-requested';
  const reviews = Array.isArray(latest) ? (latest as Record<string, unknown>[]) : [];
  return reviews.some((review) => review.state === 'COMMENTED') ? 'commented' : 'none';
}

const many = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

/** O PR que o `gh pr view` escreveu em JSON (nada, se ele não tem a forma esperada). */
function viewedPull(stdout: string): ChatPull | undefined {
  try {
    const item = JSON.parse(stdout) as Record<string, unknown>;
    const checks = { passed: 0, failed: 0, pending: 0, skipped: 0 };
    const rollup = Array.isArray(item.statusCheckRollup)
      ? (item.statusCheckRollup as Rollup[])
      : [];
    for (const check of rollup) checks[bucketOf(check)] += 1;
    const author = item.author as { login?: unknown } | null | undefined;
    const pull = chatPullSchema.safeParse({
      url: item.url,
      details: {
        title: item.title,
        state: typeof item.state === 'string' ? item.state.toLowerCase() : item.state,
        draft: item.isDraft === true,
        author: typeof author?.login === 'string' ? author.login : null,
        head: item.headRefName,
        base: item.baseRefName,
        additions: item.additions,
        deletions: item.deletions,
        changedFiles: item.changedFiles,
        commits: many(item.commits),
        comments: many(item.comments),
        createdAt: item.createdAt,
        checks,
        review: reviewOf(item.reviewDecision, item.latestReviews),
      },
    });
    return pull.success ? pull.data : undefined;
  } catch {
    return undefined;
  }
}

/** O veredito da revisão como a api do GitHub o escreve. */
const EVENTS: Readonly<Record<Review['event'], string>> = {
  approve: 'APPROVE',
  'request-changes': 'REQUEST_CHANGES',
  comment: 'COMMENT',
};

/**
 * Os campos da revisão para a api do `gh`: os textos crus (`-f`, nada de ler arquivo com `@`) e, de
 * cada comentário de linha, um objeto da lista `comments` (o número da linha tipado, com `-F`).
 */
function reviewFields(review: Review): string[] {
  const comments = review.comments.flatMap((comment) => [
    '-f',
    `comments[][path]=${comment.path}`,
    '-F',
    `comments[][line]=${String(comment.line)}`,
    '-f',
    `comments[][body]=${comment.body}`,
  ]);
  return [
    '-f',
    `event=${EVENTS[review.event]}`,
    '-f',
    `body=${review.body}`,
    '-f',
    `commit_id=${review.commit}`,
    ...comments,
  ];
}

/**
 * O que nunca passa do app para o `gh` de uma conta: o token e a pasta de outra conta (`GH_TOKEN`,
 * `GH_CONFIG_DIR`, `GITHUB_TOKEN`…), que tomariam o lugar do login da conta.
 */
const BLOCKED = /^(?:GH_|GITHUB_)/;

/**
 * O login pelo navegador, sem perguntas: no github.com, com o git por HTTPS, sem chave SSH, com o
 * escopo de mexer nos workflows além dos de sempre (repo, read:org, gist).
 */
const LOGIN = [
  'auth',
  'login',
  '--hostname',
  'github.com',
  '--git-protocol',
  'https',
  '--web',
  '--skip-ssh-key',
  '--scopes',
  'workflow',
] as const;

/** A página e o código do login, quando o `gh` já mostrou os dois (a URL só conta inteira). */
function deviceOf(output: string): { url: string; code: string } | undefined {
  const code = /one-time code:\s*([A-Z0-9]{4}-[A-Z0-9]{4})/i.exec(output)?.[1];
  const url = /https:\/\/\S+(?=\s)/.exec(output)?.[0];
  return code === undefined || url === undefined ? undefined : { url, code: code.toUpperCase() };
}

/** A última coisa que o `gh` disse (o motivo, quando ele falha). */
function lastLine(output: CommandOutput): string {
  const said = (output.stderr || output.stdout).trim();
  return said.slice(said.lastIndexOf('\n') + 1);
}

/** O que o `gh` diz quando a pasta não tem login (ou o token não vale mais). */
const SIGNED_OUT = /gh auth login|not logged in|bad credentials|HTTP 401/i;

/**
 * O GitHub pelo `gh`, cada conta na sua pasta (`GH_CONFIG_DIR`), sem nada do ambiente do app que
 * troque de conta. O login é o fluxo de dispositivo: sem terminal, o `gh` mostra o código e a página
 * e espera a pessoa entrar, sem abrir navegador nenhum (quem abre é a interface).
 */
export class GithubCliAdapter extends CodeHostProvider {
  override readonly descriptor = GITHUB;
  override readonly reader = READER;
  private readonly binary: string;

  constructor(private readonly options: GithubCliOptions) {
    super();
    this.binary = options.binary ?? 'gh';
  }

  override repository(origin: string | null): Result<string, AppError> {
    const found = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origin ?? '')?.[1];
    if (found !== undefined) return ok(found);
    return fail({
      code: 'not-code-host',
      message: `O origin desta pasta (${origin ?? 'nenhum'}) não é um repositório do GitHub.`,
    });
  }

  override runOf(check: Check): Result<string | null, AppError> {
    return ok(/\/actions\/runs\/(\d+)/.exec(check.link)?.[1] ?? null);
  }

  override readable(
    args: readonly string[],
    repository: string,
  ): Result<readonly string[], AppError> {
    const refused = refusalOf(args);
    if (refused !== null) return fail({ code: 'not-read-only', message: refused });
    return ok(scoped(args, repository));
  }

  override async login(home: string): Promise<Result<DeviceLogin, AppError>> {
    const started = this.options.runner.start(this.binary, LOGIN, this.environment(home));
    if (!started.ok) return started;
    const running = started.value;
    const done = running.exit.then((exit): Result<void, AppError> => {
      if (!exit.ok) return exit;
      if (exit.value.code === 0) return { ok: true, value: undefined };
      return fail({
        code: 'login-failed',
        message: `O login no GitHub não terminou: ${lastLine(exit.value)}`,
      });
    });
    const shown = await new Promise<{ url: string; code: string } | undefined>((resolve) => {
      let seen = '';
      running.onOutput((text) => {
        seen += text;
        const found = deviceOf(seen);
        if (found) resolve(found);
      });
      const ended = (): void => resolve(deviceOf(`${seen}\n`));
      void running.exit.then(ended, ended);
    });
    if (shown === undefined) {
      const ended = await done;
      if (!ended.ok) return ended;
      return fail({
        code: 'login-failed',
        message: 'O gh terminou sem mostrar o código do login.',
      });
    }
    const cancel = (): void => {
      running.kill();
    };
    return ok({ ...shown, cancel, done });
  }

  override async whoami(home: string): Promise<Result<string | null, AppError>> {
    const output = await this.options.runner.run(
      this.binary,
      ['api', 'user', '--jq', '.login'],
      this.environment(home),
    );
    if (!output.ok) return output;
    if (output.value.code === 0) {
      const login = output.value.stdout.trim();
      return ok(login === '' ? null : login);
    }
    if (SIGNED_OUT.test(`${output.value.stderr}\n${output.value.stdout}`)) return ok(null);
    return fail({
      code: 'github-failed',
      message: `O gh não disse quem está conectado: ${lastLine(output.value)}`,
    });
  }

  override async checkout(folder: string): Promise<Result<Checkout, AppError>> {
    const env = isolatedEnv(this.options.baseEnv, BLOCKED, {});
    const git = this.options.git ?? 'git';
    const branch = await this.options.runner.run(
      git,
      ['-C', folder, 'symbolic-ref', '--quiet', '--short', 'HEAD'],
      env,
    );
    if (!branch.ok) return branch;
    const origin = await this.options.runner.run(
      git,
      ['-C', folder, 'remote', 'get-url', 'origin'],
      env,
    );
    if (!origin.ok) return origin;
    const status = await this.options.runner.run(git, ['-C', folder, 'status', '--porcelain'], env);
    if (!status.ok) return status;
    if (status.value.code !== 0)
      return fail({
        code: 'not-a-repository',
        message: `${folder} não é uma pasta do git: ${lastLine(status.value)}`,
      });
    return ok({
      branch: branch.value.code === 0 ? branch.value.stdout.trim() : null,
      origin: origin.value.code === 0 ? origin.value.stdout.trim() : null,
      dirty: status.value.stdout.split('\n').filter((line) => line.trim() !== ''),
    });
  }

  override async push(
    home: string,
    folder: string,
    target: { readonly repository: string; readonly branch: string },
  ): Promise<Result<string, AppError>> {
    const url = `https://github.com/${target.repository}.git`;
    const helper = `!${this.binary} auth git-credential`;
    const output = await this.options.runner.run(
      this.options.git ?? 'git',
      [
        '-C',
        folder,
        '-c',
        'credential.helper=',
        '-c',
        `credential.helper=${helper}`,
        'push',
        url,
        `HEAD:refs/heads/${target.branch}`,
      ],
      { ...this.environment(home), GIT_TERMINAL_PROMPT: '0' },
    );
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(`${output.value.stderr}${output.value.stdout}`.trim());
    return fail({
      code: 'push-failed',
      message: `O push não foi: ${(output.value.stderr || output.value.stdout).trim()}`,
    });
  }

  override async hasBranch(
    home: string,
    repository: string,
    branch: string,
  ): Promise<Result<boolean, AppError>> {
    const path = `repos/${repository}/branches/${encodeURIComponent(branch)}`;
    return ok((await this.read(home, ['api', path])).ok);
  }

  override async open(
    home: string,
    pull: PullRequest,
  ): Promise<Result<OpenedPullRequest, AppError>> {
    const args = [
      'pr',
      'create',
      '--repo',
      pull.repository,
      '--head',
      pull.head,
      '--title',
      pull.title,
      '--body',
      pull.body,
      ...(pull.base === null ? [] : ['--base', pull.base]),
      ...(pull.draft ? ['--draft'] : []),
    ];
    const output = await this.options.runner.run(this.binary, args, this.environment(home));
    if (!output.ok) return output;
    const said = `${output.value.stdout}\n${output.value.stderr}`;
    const url = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/[1-9]\d*/.exec(said)?.[0];
    if (url !== undefined && (output.value.code === 0 || /already exists/i.test(said)))
      return ok({ url, created: output.value.code === 0 });
    return fail({
      code: 'pull-request-failed',
      message: `O pull request não abriu: ${lastLine(output.value)}`,
    });
  }

  override async pullOf(
    home: string,
    repository: string,
    branch: string,
  ): Promise<Result<ChatPull | null, AppError>> {
    const output = await this.options.runner.run(
      this.binary,
      ['pr', 'view', branch, '--repo', repository, '--json', VIEW_FIELDS],
      this.environment(home),
    );
    if (!output.ok) return output;
    if (output.value.code !== 0 && NO_PULL.test(`${output.value.stderr}${output.value.stdout}`))
      return ok(null);
    const pull = output.value.code === 0 ? viewedPull(output.value.stdout) : undefined;
    if (pull !== undefined) return ok(pull);
    return fail({
      code: 'pull-failed',
      message: `O gh não disse o pull request da branch ${branch}: ${lastLine(output.value)}`,
    });
  }

  override async pulls(
    home: string,
    repository: string,
  ): Promise<Result<readonly OpenPull[], AppError>> {
    const output = await this.options.runner.run(
      this.binary,
      [
        'pr',
        'list',
        '--repo',
        repository,
        '--state',
        'open',
        '--limit',
        PULL_LIMIT,
        '--json',
        PULL_FIELDS,
      ],
      this.environment(home),
    );
    if (!output.ok) return output;
    const pulls = output.value.code === 0 ? pullsOf(output.value.stdout) : undefined;
    if (pulls !== undefined) return ok(pulls);
    return fail({
      code: 'pulls-failed',
      message: `O gh não disse os pull requests abertos: ${lastLine(output.value)}`,
    });
  }

  override async review(
    home: string,
    repository: string,
    number: number,
    review: Review,
  ): Promise<Result<string, AppError>> {
    const path = `repos/${repository}/pulls/${String(number)}/reviews`;
    const output = await this.options.runner.run(
      this.binary,
      ['api', '--method', 'POST', path, ...reviewFields(review), '--jq', '.html_url'],
      this.environment(home),
    );
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(output.value.stdout.trim());
    return fail({
      code: 'review-failed',
      message: `A revisão não foi publicada: ${lastLine(output.value)}`,
    });
  }

  override async merge(
    home: string,
    repository: string,
    number: number,
    merge: Merge,
  ): Promise<Result<string, AppError>> {
    // Um rascunho não entra: ele sai do rascunho antes (os pull requests da fábrica abrem assim).
    const ready = await this.ready(home, repository, number);
    if (!ready.ok) return ready;
    const output = await this.options.runner.run(
      this.binary,
      [
        'pr',
        'merge',
        String(number),
        '--repo',
        repository,
        `--${merge.method}`,
        '--match-head-commit',
        merge.commit,
      ],
      this.environment(home),
    );
    if (!output.ok) return output;
    if (output.value.code === 0) return ok((output.value.stdout || output.value.stderr).trim());
    return fail({
      code: 'merge-failed',
      message: `O merge não foi feito: ${lastLine(output.value)}`,
    });
  }

  /** Tira o pull request do rascunho, se ele está nele: `true` quando tirou. */
  private async ready(
    home: string,
    repository: string,
    number: number,
  ): Promise<Result<boolean, AppError>> {
    const env = this.environment(home);
    const which = [String(number), '--repo', repository];
    const viewed = await this.options.runner.run(
      this.binary,
      ['pr', 'view', ...which, '--json', 'isDraft', '--jq', '.isDraft'],
      env,
    );
    if (!viewed.ok) return viewed;
    if (viewed.value.code !== 0)
      return fail({
        code: 'merge-failed',
        message: `O merge não foi feito: ${lastLine(viewed.value)}`,
      });
    if (viewed.value.stdout.trim() !== 'true') return ok(false);
    const marked = await this.options.runner.run(this.binary, ['pr', 'ready', ...which], env);
    if (!marked.ok) return marked;
    if (marked.value.code === 0) return ok(true);
    return fail({
      code: 'merge-failed',
      message: `O pull request não saiu do rascunho: ${lastLine(marked.value)}`,
    });
  }

  override async checks(
    home: string,
    repository: string,
    branch: string,
  ): Promise<Result<readonly Check[], AppError>> {
    const output = await this.options.runner.run(
      this.binary,
      ['pr', 'checks', branch, '--repo', repository, '--json', CHECK_FIELDS],
      this.environment(home),
    );
    if (!output.ok) return output;
    const checks = checksOf(output.value.stdout);
    if (checks !== undefined) return ok(checks);
    if (/no checks reported/i.test(`${output.value.stderr}${output.value.stdout}`)) return ok([]);
    return fail({
      code: 'checks-failed',
      message: `O gh não disse os checks: ${lastLine(output.value)}`,
    });
  }

  override async failedLog(
    home: string,
    repository: string,
    run: string,
  ): Promise<Result<string, AppError>> {
    const output = await this.options.runner.run(
      this.binary,
      ['run', 'view', run, '--repo', repository, '--log-failed'],
      this.environment(home),
    );
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(output.value.stdout);
    return fail({ code: 'log-failed', message: `O gh não deu o log: ${lastLine(output.value)}` });
  }

  override async read(home: string, args: readonly string[]): Promise<Result<string, AppError>> {
    const output = await this.options.runner.run(this.binary, args, this.environment(home));
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(output.value.stdout);
    return fail({
      code: 'gh-failed',
      message: (output.value.stderr || output.value.stdout).trim(),
    });
  }

  override async pause(ms: number): Promise<Result<void, AppError>> {
    await (this.options.pause?.(ms) ??
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));
    return { ok: true, value: undefined };
  }

  /** O ambiente do `gh` de uma conta: o do app sem o que troca de conta, mais a pasta dela. */
  private environment(home: string): Record<string, string> {
    return isolatedEnv(this.options.baseEnv, BLOCKED, {
      GH_CONFIG_DIR: home,
      GH_NO_UPDATE_NOTIFIER: '1',
    });
  }
}
