import { describe, expect, test } from 'vitest';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GithubCliAdapter } from './github-cli.adapter';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/** O ambiente do app: com um token e a pasta de outro `gh`, que nunca chegam à conta. */
const BASE = {
  PATH: '/usr/bin',
  HOME: '/home/ana',
  GH_TOKEN: 'ghp_do_app',
  GH_CONFIG_DIR: '/home/ana/.config/gh',
  GITHUB_TOKEN: 'ghp_do_ci',
  VAZIA: undefined,
};

/** O ambiente que o `gh` da conta recebe. */
const ACCOUNT_ENV = {
  PATH: '/usr/bin',
  HOME: '/home/ana',
  GH_CONFIG_DIR: '/privada/github/conta',
  GH_NO_UPDATE_NOTIFIER: '1',
};

const LOGIN_ARGS = [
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
];

/** Um runner com um `gh` interativo que diz as falas `lines` e termina com `exit`. */
function starting(
  lines: readonly string[],
  exit: Promise<Result<CommandOutput, AppError>> = new Promise(() => {}),
): { runner: CommandRunner; calls: Call[]; killed: number[] } {
  const calls: Call[] = [];
  const killed: number[] = [];
  return {
    runner: {
      run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
      start: (command, args, env) => {
        calls.push({ command, args, env });
        return ok({
          onOutput: (listener) => lines.forEach((line) => listener(line)),
          write: () => {},
          kill: () => killed.push(calls.length),
          exit,
        });
      },
    },
    calls,
    killed,
  };
}

function printing(code: number, stdout: string, stderr = ''): Result<CommandOutput, AppError> {
  return ok({ code, stdout, stderr });
}

/** Uma janela da cota com folga, que volta em 2100 (nenhum orçamento atrapalha). */
const ROOM = { limit: 5000, remaining: 5000, reset: 4102444800, used: 0 };

/** O que o `gh api rate_limit` responde em qualquer ordem: a cota de uma conta com folga. */
const STANDING: Readonly<Record<string, Result<CommandOutput, AppError>>> = {
  'api rate_limit': printing(
    0,
    JSON.stringify({ resources: { core: ROOM, graphql: ROOM, search: { ...ROOM, limit: 30 } } }),
  ),
};

/**
 * Um runner que anota cada chamada e devolve as saídas na ordem; o `rate_limit` do orçamento ele
 * responde à parte, sem anotar.
 */
function scripted(...outputs: Result<CommandOutput, AppError>[]): {
  runner: CommandRunner;
  calls: Call[];
} {
  const calls: Call[] = [];
  const next = (call: Call): Result<CommandOutput, AppError> => {
    calls.push(call);
    return outputs[calls.length - 1] ?? fail({ code: 'unscripted', message: 'Sem saída.' });
  };
  return {
    runner: {
      run: (command, args, env) =>
        Promise.resolve(STANDING[args.join(' ')] ?? next({ command, args, env })),
      start: () => fail({ code: 'unscripted', message: 'Sem programa.' }),
    },
    calls,
  };
}

/** A recusa de um comando gh que não só lê. */
function notReadOnly(message: string) {
  return fail({ code: 'not-read-only', message });
}

describe('GithubCliAdapter (github)', () => {
  test('[GHCLI-BUS-U01] the login shows the page and the code as gh prints them, in the folder of the account and with nothing of the app that swaps accounts', async () => {
    const { runner, calls } = starting(
      [
        '\n! First copy your one-time ',
        'code: 7ec0-6b91\nOpen this URL to continue in your web browser: https://github.com/lo',
        'gin/device\n',
      ],
      Promise.resolve(printing(0, '')),
    );
    const login = await new GithubCliAdapter({ runner, baseEnv: BASE }).login(
      '/privada/github/conta',
    );
    expect(login.ok && [login.value.url, login.value.code]).toStrictEqual([
      'https://github.com/login/device',
      '7EC0-6B91',
    ]);
    expect(await (login.ok && login.value.done)).toStrictEqual({ ok: true, value: undefined });
    expect(calls).toStrictEqual([{ command: 'gh', args: LOGIN_ARGS, env: ACCOUNT_ENV }]);
  });

  test('[GHCLI-BUS-U02] a login that gh ends badly says why, and one that ends without the code fails', async () => {
    const refused = starting(
      ['! First copy your one-time code: ABCD-1234\nOpen: https://github.com/login/device\n'],
      Promise.resolve(printing(1, '', 'Iniciando…\nerror: the device code expired\n')),
    );
    const silent = starting(['gh: algo deu errado\n'], Promise.resolve(printing(0, '')));
    const broken = starting([], Promise.resolve(printing(4, '', 'gh: sem rede')));
    const login = await new GithubCliAdapter({ runner: refused.runner, baseEnv: {} }).login('/c');
    expect(await (login.ok && login.value.done)).toStrictEqual({
      ok: false,
      error: {
        code: 'login-failed',
        message: 'O login no GitHub não terminou: error: the device code expired',
      },
    });
    expect(
      await new GithubCliAdapter({ runner: silent.runner, baseEnv: {} }).login('/c'),
    ).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O gh terminou sem mostrar o código do login.' },
    });
    expect(
      await new GithubCliAdapter({ runner: broken.runner, baseEnv: {} }).login('/c'),
    ).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login no GitHub não terminou: gh: sem rede' },
    });
  });

  test('[GHCLI-BUS-U03] cancelling the login ends gh, and a gh that does not start is the answer', async () => {
    const { runner, killed } = starting([
      '! First copy your one-time code: ABCD-1234\nOpen: https://github.com/login/device\n',
    ]);
    const login = await new GithubCliAdapter({ runner, baseEnv: {}, binary: '/opt/gh' }).login(
      '/c',
    );
    expect(login.ok && login.value.cancel()).toBeUndefined();
    expect(killed).toStrictEqual([1]);
    const missing = scripted();
    expect(
      await new GithubCliAdapter({ runner: missing.runner, baseEnv: {} }).login('/c'),
    ).toStrictEqual({
      ok: false,
      error: { code: 'unscripted', message: 'Sem programa.' },
    });
  });

  test('[GHCLI-BUS-U04] whoami is the login of the account; no login (or a dead token) is null; anything else fails', async () => {
    const { runner, calls } = scripted(
      printing(0, 'ana-souza\n'),
      printing(4, '', 'To get started with GitHub CLI, please run:  gh auth login\n'),
      printing(1, '', 'gh: Bad credentials (HTTP 401)\n'),
      printing(1, '', 'error connecting to api.github.com\n'),
      fail({ code: 'spawn-failed', message: 'Não deu para rodar o gh.' }),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    expect(await github.whoami('/privada/github/conta')).toStrictEqual({
      ok: true,
      value: 'ana-souza',
    });
    expect(await github.whoami('/privada/github/conta')).toStrictEqual({ ok: true, value: null });
    expect(await github.whoami('/privada/github/conta')).toStrictEqual({ ok: true, value: null });
    expect(await github.whoami('/privada/github/conta')).toStrictEqual({
      ok: false,
      error: {
        code: 'github-failed',
        message: 'O gh não disse quem está conectado: error connecting to api.github.com',
      },
    });
    expect(await github.whoami('/privada/github/conta')).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: 'Não deu para rodar o gh.' },
    });
    expect(calls[0]).toStrictEqual({
      command: 'gh',
      args: ['api', 'user', '--jq', '.login'],
      env: ACCOUNT_ENV,
    });
  });

  test('[GHCLI-BUS-U05] checkout reads the branch, the origin and what is not committed, with no account at all', async () => {
    const { runner, calls } = scripted(
      printing(0, 'verbo/busca\n'),
      printing(0, 'git@github.com:ana/loja.git\n'),
      printing(0, ' M a.ts\n?? b.ts\n'),
      printing(1, ''),
      printing(2, '', 'error: No such remote'),
      printing(0, ''),
      printing(0, 'x\n'),
      printing(0, ''),
      printing(128, '', 'fatal: not a git repository'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    expect(await github.checkout('/copias/busca')).toStrictEqual({
      ok: true,
      value: {
        branch: 'verbo/busca',
        origin: 'git@github.com:ana/loja.git',
        dirty: [' M a.ts', '?? b.ts'],
      },
    });
    expect(await github.checkout('/copias/solta')).toStrictEqual({
      ok: true,
      value: { branch: null, origin: null, dirty: [] },
    });
    expect(await github.checkout('/fora')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-a-repository',
        message: '/fora não é uma pasta do git: fatal: not a git repository',
      },
    });
    expect(calls.slice(0, 3)).toStrictEqual([
      {
        command: 'git',
        args: ['-C', '/copias/busca', 'symbolic-ref', '--quiet', '--short', 'HEAD'],
        env: { PATH: '/usr/bin', HOME: '/home/ana' },
      },
      {
        command: 'git',
        args: ['-C', '/copias/busca', 'remote', 'get-url', 'origin'],
        env: { PATH: '/usr/bin', HOME: '/home/ana' },
      },
      {
        command: 'git',
        args: ['-C', '/copias/busca', 'status', '--porcelain'],
        env: { PATH: '/usr/bin', HOME: '/home/ana' },
      },
    ]);
  });

  test('[GHCLI-BUS-U06] push goes by the HTTPS of GitHub with gh as the credential of the account, never forced', async () => {
    const { runner, calls } = scripted(
      printing(0, '', 'To https://github.com/ana/loja.git\n * [new branch] HEAD -> verbo/busca\n'),
      printing(1, '', ' ! [rejected] HEAD -> verbo/busca (non-fast-forward)\n'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    const target = { repository: 'ana/loja', branch: 'verbo/busca' };
    expect(await github.push('/privada/github/conta', '/copias/busca', target)).toStrictEqual({
      ok: true,
      value: 'To https://github.com/ana/loja.git\n * [new branch] HEAD -> verbo/busca',
    });
    expect(await github.push('/privada/github/conta', '/copias/busca', target)).toStrictEqual({
      ok: false,
      error: {
        code: 'push-failed',
        message: 'O push não foi: ! [rejected] HEAD -> verbo/busca (non-fast-forward)',
      },
    });
    expect(calls[0]).toStrictEqual({
      command: 'git',
      args: [
        '-C',
        '/copias/busca',
        '-c',
        'credential.helper=',
        '-c',
        'credential.helper=!gh auth git-credential',
        'push',
        'https://github.com/ana/loja.git',
        'HEAD:refs/heads/verbo/busca',
      ],
      env: { ...ACCOUNT_ENV, GIT_TERMINAL_PROMPT: '0' },
    });
  });

  test('[GHCLI-BUS-U07] open creates the pull request, finds the one that already exists, or says why it did not open', async () => {
    const { runner, calls } = scripted(
      printing(0, 'https://github.com/ana/loja/pull/7\n'),
      printing(
        1,
        '',
        'a pull request for branch "verbo/busca" into branch "main" already exists:\nhttps://github.com/ana/loja/pull/5\n',
      ),
      printing(
        1,
        '',
        'pull request create failed: GraphQL: No commits between main and verbo/busca\n',
      ),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    const pull = {
      repository: 'ana/loja',
      head: 'verbo/busca',
      base: 'develop',
      title: 'Busca',
      body: 'Texto',
      draft: true,
    };
    expect(await github.open('/privada/github/conta', pull)).toStrictEqual({
      ok: true,
      value: { url: 'https://github.com/ana/loja/pull/7', created: true },
    });
    expect(
      await github.open('/privada/github/conta', { ...pull, base: null, draft: false }),
    ).toStrictEqual({
      ok: true,
      value: { url: 'https://github.com/ana/loja/pull/5', created: false },
    });
    expect(await github.open('/privada/github/conta', pull)).toStrictEqual({
      ok: false,
      error: {
        code: 'pull-request-failed',
        message:
          'O pull request não abriu: pull request create failed: GraphQL: No commits between main and verbo/busca',
      },
    });
    expect(calls.slice(0, 2).map((call) => call.args)).toStrictEqual([
      [
        'pr',
        'create',
        '--repo',
        'ana/loja',
        '--head',
        'verbo/busca',
        '--title',
        'Busca',
        '--body',
        'Texto',
        '--base',
        'develop',
        '--draft',
      ],
      [
        'pr',
        'create',
        '--repo',
        'ana/loja',
        '--head',
        'verbo/busca',
        '--title',
        'Busca',
        '--body',
        'Texto',
      ],
    ]);
  });

  test('[GHCLI-BUS-U08] checks reads the JSON of gh even while pending or failing; none reported is none', async () => {
    const json = JSON.stringify([
      { name: 'unit', workflow: 'CI', bucket: 'pass', link: 'https://x/runs/1' },
      { name: 'e2e', bucket: 'pending' },
      { name: 'estranho', bucket: 'talvez' },
    ]);
    const { runner, calls } = scripted(
      printing(8, json),
      printing(1, '', "no checks reported on the 'verbo/busca' branch\n"),
      printing(1, '', 'HTTP 404: Not Found\n'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    expect(await github.checks('/privada/github/conta', 'ana/loja', 'verbo/busca')).toStrictEqual({
      ok: true,
      value: [
        { name: 'unit', workflow: 'CI', bucket: 'pass', link: 'https://x/runs/1' },
        { name: 'e2e', workflow: '', bucket: 'pending', link: '' },
      ],
    });
    expect(await github.checks('/privada/github/conta', 'ana/loja', 'verbo/busca')).toStrictEqual({
      ok: true,
      value: [],
    });
    expect(await github.checks('/privada/github/conta', 'ana/loja', 'verbo/busca')).toStrictEqual({
      ok: false,
      error: { code: 'checks-failed', message: 'O gh não disse os checks: HTTP 404: Not Found' },
    });
    expect(calls[0]?.args).toStrictEqual([
      'pr',
      'checks',
      'verbo/busca',
      '--repo',
      'ana/loja',
      '--json',
      'name,workflow,bucket,link',
    ]);
  });

  test('[GHCLI-BUS-U09] the failed log of a run and the commands that read are what gh wrote, or why it failed; pause waits the time given', async () => {
    const { runner, calls } = scripted(
      printing(0, 'e2e\tFAIL\n'),
      printing(1, '', 'run 12 not found\n'),
      printing(0, '[]\n'),
      printing(1, '', 'no pull requests found\n'),
    );
    const waited: number[] = [];
    const github = new GithubCliAdapter({
      runner,
      baseEnv: BASE,
      pause: (ms) => {
        waited.push(ms);
        return Promise.resolve();
      },
    });
    expect(await github.failedLog('/c', 'ana/loja', '12')).toStrictEqual({
      ok: true,
      value: 'e2e\tFAIL\n',
    });
    expect(await github.failedLog('/c', 'ana/loja', '12')).toStrictEqual({
      ok: false,
      error: { code: 'log-failed', message: 'O gh não deu o log: run 12 not found' },
    });
    expect(await github.read('/c', ['pr', 'list'])).toStrictEqual({ ok: true, value: '[]\n' });
    expect(await github.read('/c', ['pr', 'list'])).toStrictEqual({
      ok: false,
      error: { code: 'gh-failed', message: 'no pull requests found' },
    });
    await github.pause(30_000);
    expect(waited).toStrictEqual([30_000]);
    expect(calls[0]?.args).toStrictEqual([
      'run',
      'view',
      '12',
      '--repo',
      'ana/loja',
      '--log-failed',
    ]);
  });

  test('[GHCLI-BUS-U10] declares GitHub (the id names the files of the accounts) and the read tool by gh, as the agents know it', () => {
    const github = new GithubCliAdapter({ runner: scripted().runner, baseEnv: {} });
    expect(github.descriptor).toStrictEqual({
      id: 'github',
      label: 'GitHub',
      mcp: 'https://api.githubcopilot.com/mcp/',
    });
    expect([github.reader.tool, github.reader.program]).toStrictEqual(['github', 'gh']);
  });

  test('[GHCLI-BUS-U11] readable takes only the gh commands that read, in the repository of the folder unless one is named', () => {
    const github = new GithubCliAdapter({ runner: scripted().runner, baseEnv: {} });
    const ready = (args: readonly string[]) => github.readable(args, 'ana/loja');
    expect(ready(['pr', 'view', '7', '--comments'])).toStrictEqual(
      ok(['pr', 'view', '7', '--comments', '--repo', 'ana/loja']),
    );
    expect(ready(['repo', 'view'])).toStrictEqual(ok(['repo', 'view', 'ana/loja']));
    expect(ready(['api', 'repos/ana/loja/pulls/7/comments'])).toStrictEqual(
      ok(['api', 'repos/ana/loja/pulls/7/comments']),
    );
    expect(ready(['issue', 'list', '-R', 'ana/outra'])).toStrictEqual(
      ok(['issue', 'list', '-R', 'ana/outra']),
    );
    expect(ready(['pr', 'merge', '7'])).toStrictEqual(
      notReadOnly('gh pr só aceita, aqui, view, list, diff, checks, status.'),
    );
    expect(ready(['auth', 'token'])).toStrictEqual(
      notReadOnly(
        'O comando gh auth não está entre os de leitura: pr, issue, run, workflow, release, repo, search, api.',
      ),
    );
    const writes = notReadOnly('A api do gh, aqui, só lê: sem método, campos (-f, -F) ou corpo.');
    expect(ready(['api', '-X', 'DELETE', 'repos/ana/loja'])).toStrictEqual(writes);
    expect(ready(['api', 'repos/ana/loja/issues', '-fbody=oi'])).toStrictEqual(writes);
  });

  test('[GHCLI-BUS-U12] the repository of an origin on GitHub, the run of a check by its link, and whether a branch exists by the api', async () => {
    const { runner, calls } = scripted(printing(0, '{}'), printing(1, '', 'HTTP 404\n'));
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    expect(github.repository('git@github.com:ana/loja.git')).toStrictEqual(ok('ana/loja'));
    expect(github.repository('https://github.com/ana/loja')).toStrictEqual(ok('ana/loja'));
    expect(github.repository('https://gitlab.com/ana/loja.git')).toStrictEqual(
      fail({
        code: 'not-code-host',
        message:
          'O origin desta pasta (https://gitlab.com/ana/loja.git) não é um repositório do GitHub.',
      }),
    );
    const check = { name: 'e2e', workflow: 'CI', bucket: 'fail', link: '' } as const;
    expect(
      github.runOf({ ...check, link: 'https://github.com/ana/loja/actions/runs/12/job/2' }),
    ).toStrictEqual(ok('12'));
    expect(github.runOf(check)).toStrictEqual(ok(null));
    expect(await github.hasBranch('/c', 'ana/loja', 'hunter/busca')).toStrictEqual(ok(true));
    expect(await github.hasBranch('/c', 'ana/loja', 'nova')).toStrictEqual(ok(false));
    expect(calls[0]?.args).toStrictEqual(['api', 'repos/ana/loja/branches/hunter%2Fbusca']);
  });

  test('[GHCLI-BUS-U13] pulls lists the open pull requests of the repository, oldest first, with the ref of their code', async () => {
    const json = JSON.stringify([
      {
        number: 13,
        title: 'Filtro',
        html_url: 'https://github.com/ana/loja/pull/13',
        draft: true,
        created_at: '2026-11-29T10:00:00Z',
        head: { ref: 'ana/filtro', sha: 'def456', repo: { full_name: 'bia/loja' } },
        base: { ref: 'main', repo: { full_name: 'ana/loja' } },
      },
      {
        number: 12,
        title: 'Busca',
        html_url: 'https://github.com/ana/loja/pull/12',
        draft: false,
        created_at: '2026-11-28T10:00:00Z',
        head: { ref: 'ana/busca', sha: 'abc123', repo: { full_name: 'ana/loja' } },
        base: { ref: 'main', repo: { full_name: 'ana/loja' } },
      },
      { number: 14, title: 'Sem commit' },
    ]);
    const { runner, calls } = scripted(
      printing(0, `HTTP/2.0 200 OK\nEtag: "a1"\n\n${json}`),
      printing(1, '', 'HTTP 404: Not Found\n'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    expect(await github.pulls('/privada/github/conta', 'ana/loja')).toStrictEqual({
      ok: true,
      value: [
        {
          number: 12,
          title: 'Busca',
          url: 'https://github.com/ana/loja/pull/12',
          draft: false,
          created: '2026-11-28T10:00:00Z',
          branch: 'ana/busca',
          base: 'main',
          commit: 'abc123',
          ref: 'refs/pull/12/head',
          fork: false,
        },
        {
          number: 13,
          title: 'Filtro',
          url: 'https://github.com/ana/loja/pull/13',
          draft: true,
          created: '2026-11-29T10:00:00Z',
          branch: 'ana/filtro',
          base: 'main',
          commit: 'def456',
          ref: 'refs/pull/13/head',
          fork: true,
        },
      ],
    });
    expect(await github.pulls('/privada/github/conta', 'ana/loja')).toStrictEqual({
      ok: false,
      error: {
        code: 'pulls-failed',
        message: 'O gh não disse os pull requests abertos: HTTP 404: Not Found',
      },
    });
    expect(calls.map(({ args }) => args)).toStrictEqual([
      ['api', '-i', 'repos/ana/loja/pulls?state=open&per_page=100&page=1'],
      [
        'api',
        '-i',
        '-H',
        'If-None-Match: "a1"',
        'repos/ana/loja/pulls?state=open&per_page=100&page=1',
      ],
    ]);
    expect(calls[0]?.env).toStrictEqual(ACCOUNT_ENV);
  });

  test('[GHCLI-BUS-U14] review posts the verdict, the text, the commit and each line comment by the api, as the account', async () => {
    const { runner, calls } = scripted(
      printing(0, 'https://github.com/ana/loja/pull/12#pullrequestreview-9\n'),
      printing(1, '', 'HTTP 422: Can not approve your own pull request\n'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    const review = {
      event: 'request-changes' as const,
      body: '@todo: rever',
      commit: 'abc123',
      comments: [{ path: 'src/busca.ts', line: 7, body: 'Placa vazia.' }],
    };
    expect(await github.review('/privada/github/conta', 'ana/loja', 12, review)).toStrictEqual({
      ok: true,
      value: 'https://github.com/ana/loja/pull/12#pullrequestreview-9',
    });
    expect(
      await github.review('/privada/github/conta', 'ana/loja', 12, { ...review, event: 'approve' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'review-failed',
        message: 'A revisão não foi publicada: HTTP 422: Can not approve your own pull request',
      },
    });
    expect(calls[0]?.args).toStrictEqual([
      'api',
      '--method',
      'POST',
      'repos/ana/loja/pulls/12/reviews',
      '-f',
      'event=REQUEST_CHANGES',
      '-f',
      'body=@todo: rever',
      '-f',
      'commit_id=abc123',
      '-f',
      'comments[][path]=src/busca.ts',
      '-F',
      'comments[][line]=7',
      '-f',
      'comments[][body]=Placa vazia.',
      '--jq',
      '.html_url',
    ]);
    expect(calls[1]?.args[5]).toBe('event=APPROVE');
    expect(calls[0]?.env).toStrictEqual(ACCOUNT_ENV);
  });

  test('[GHCLI-BUS-U15] merge merges the pull request by the method given, only at the reviewed commit', async () => {
    const { runner, calls } = scripted(
      printing(0, 'false\n'),
      printing(0, '', '✓ Squashed and merged pull request #12\n'),
      printing(0, 'false\n'),
      printing(1, '', 'GraphQL: Head branch was modified. Review and try the merge again.\n'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    const merge = { method: 'squash' as const, commit: 'abc123' };
    expect(await github.merge('/privada/github/conta', 'ana/loja', 12, merge)).toStrictEqual({
      ok: true,
      value: '✓ Squashed and merged pull request #12',
    });
    expect(await github.merge('/privada/github/conta', 'ana/loja', 12, merge)).toStrictEqual({
      ok: false,
      error: {
        code: 'merge-failed',
        message:
          'O merge não foi feito: GraphQL: Head branch was modified. Review and try the merge again.',
      },
    });
    expect(calls[0]?.args).toStrictEqual([
      'pr',
      'view',
      '12',
      '--repo',
      'ana/loja',
      '--json',
      'isDraft',
      '--jq',
      '.isDraft',
    ]);
    expect(calls[1]?.args).toStrictEqual([
      'pr',
      'merge',
      '12',
      '--repo',
      'ana/loja',
      '--squash',
      '--match-head-commit',
      'abc123',
    ]);
    expect(calls[1]?.env).toStrictEqual(ACCOUNT_ENV);
  });

  test('[GHCLI-BUS-U16] a draft leaves the draft before the merge; if it cannot, there is no merge', async () => {
    const { runner, calls } = scripted(
      printing(0, 'true\n'),
      printing(0, '', '✓ Pull request #12 is marked as "ready for review"\n'),
      printing(0, '', '✓ Merged pull request #12\n'),
      printing(0, 'true\n'),
      printing(1, '', 'GraphQL: Resource not accessible by integration\n'),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    const merge = { method: 'merge' as const, commit: 'abc123' };
    expect(await github.merge('/privada/github/conta', 'ana/loja', 12, merge)).toStrictEqual({
      ok: true,
      value: '✓ Merged pull request #12',
    });
    expect(calls.map((call) => call.args.slice(0, 2))).toStrictEqual([
      ['pr', 'view'],
      ['pr', 'ready'],
      ['pr', 'merge'],
    ]);
    expect(calls[1]?.args).toStrictEqual(['pr', 'ready', '12', '--repo', 'ana/loja']);
    expect(await github.merge('/privada/github/conta', 'ana/loja', 12, merge)).toStrictEqual({
      ok: false,
      error: {
        code: 'merge-failed',
        message:
          'O pull request não saiu do rascunho: GraphQL: Resource not accessible by integration',
      },
    });
    expect(calls.length).toBe(5);
  });

  test('[GHCLI-BUS-U17] pullsOf asks for the newest pull request of each branch in one query; a branch without one is null, and a failure says why', async () => {
    const json = JSON.stringify({
      data: { rateLimit: { cost: 1 }, repository: { b0: { nodes: [] } } },
    });
    const unseen = "GraphQL: Could not resolve to a Repository with the name 'ana/loja'.";
    const { runner, calls } = scripted(
      printing(0, json),
      printing(1, '', 'gh: HTTP 502\n'),
      printing(1, '', `${unseen}\n`),
    );
    const github = new GithubCliAdapter({ runner, baseEnv: BASE });
    const home = '/privada/github/conta';
    expect(await github.pullsOf(home, 'ana/loja', ['ana/nada'])).toStrictEqual(
      ok(new Map([['ana/nada', null]])),
    );
    expect(await github.pullsOf(home, 'ana/loja', ['ana/nada'])).toStrictEqual(
      fail({
        code: 'pull-failed',
        message: 'O gh não disse os pull requests de ana/loja: gh: HTTP 502',
      }),
    );
    expect(await github.pullsOf(home, 'ana/loja', ['ana/nada'])).toStrictEqual(
      fail({
        code: 'not-found',
        message: `O gh não disse os pull requests de ana/loja: ${unseen}`,
      }),
    );
    expect(calls[0]?.args.filter((arg) => !arg.startsWith('query='))).toStrictEqual([
      'api',
      'graphql',
      '-f',
      '-f',
      'owner=ana',
      '-f',
      'name=loja',
      '-f',
      'h0=ana/nada',
    ]);
    // A query inteira de um lote de 1, como foi validada contra o GitHub (sem `errors`, 1 ponto).
    expect(calls[0]?.args[3]).toBe(
      [
        'query=query($owner: String!, $name: String!, $h0: String!) { rateLimit { cost }',
        '  repository(owner: $owner, name: $name) {',
        'b0: pullRequests(headRefName: $h0, first: 1, orderBy: {field: CREATED_AT, direction: DESC}) { nodes { ...pull } }',
        '} }',
        'fragment pull on PullRequest { url title state isDraft author { login } headRefName',
        '  baseRefName additions deletions changedFiles createdAt reviewDecision commits { totalCount }',
        '  comments { totalCount } latestReviews(first: 20) { nodes { state } } tip: commits(last: 1) { nodes {',
        '  commit { statusCheckRollup { contexts(first: 1) { checkRunCountsByState { state count }',
        '  statusContextCountsByState { state count } } } } } } }',
      ].join('\n'),
    );
  });
});
