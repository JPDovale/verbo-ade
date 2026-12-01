import {
  isolatedEnv,
  type CommandOutput,
  type CommandRunner,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  GithubProvider,
  type Check,
  type Checkout,
  type DeviceLogin,
  type PullRequest,
  type OpenedPullRequest,
} from '../github.provider';

/** Como o adapter roda o `gh`: quem roda programas, o ambiente do app e o binário. */
export interface CliOptions {
  readonly runner: CommandRunner;
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  /** O `gh` a rodar (sem ele, o do PATH). */
  readonly binary?: string;
  /** O `git` a rodar (sem ele, o do PATH). */
  readonly git?: string;
  /** Como esperar entre uma olhada nos checks e outra (sem ele, o relógio de verdade). */
  readonly pause?: (ms: number) => Promise<void>;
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
export class CliAdapter extends GithubProvider {
  private readonly binary: string;

  constructor(private readonly options: CliOptions) {
    super();
    this.binary = options.binary ?? 'gh';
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
      void running.exit.then(() => resolve(deviceOf(`${seen}\n`)));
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
