import { describe, expect, test } from 'vitest';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GhAdapter } from './gh.adapter';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/** O ambiente do app: com um token e a pasta de outro `gh`, que nunca chegam à conta. */
const BASE = {
  PATH: '/usr/bin',
  GH_TOKEN: 'ghp_do_app',
  GITHUB_TOKEN: 'ghp_do_ci',
  VAZIA: undefined,
};

/** O ambiente que o `gh` da conta recebe. */
const ACCOUNT_ENV = {
  PATH: '/usr/bin',
  GH_CONFIG_DIR: '/privada/github/conta',
  GH_NO_UPDATE_NOTIFIER: '1',
};

const AT = { home: '/privada/github/conta', repository: 'ana/loja' };

/** O `gh` deu certo e escreveu `stdout`. */
const said = (stdout: string): Result<CommandOutput, AppError> =>
  ok({ code: 0, stdout, stderr: '' });

/** O `gh` falhou e disse `stderr`. */
const refused = (stderr: string, stdout = ''): Result<CommandOutput, AppError> =>
  ok({ code: 1, stdout, stderr });

/** Um runner que anota cada chamada e devolve as saídas na ordem. */
function scripted(...outputs: Result<CommandOutput, AppError>[]): {
  adapter: GhAdapter;
  calls: Call[];
} {
  const calls: Call[] = [];
  const runner: CommandRunner = {
    run: (command, args, env) => {
      calls.push({ command, args, env });
      const output = outputs[calls.length - 1];
      return Promise.resolve(output ?? fail({ code: 'unscripted', message: 'Sem saída.' }));
    },
    start: () => fail({ code: 'unscripted', message: 'Sem programa.' }),
  };
  return { adapter: new GhAdapter({ runner, baseEnv: BASE, binary: '/opt/gh' }), calls };
}

describe('GhAdapter', () => {
  test('[GHISS-BUS-U01] lists the repository labels through every page, with the account login and nothing of the app env', async () => {
    const { adapter, calls } = scripted(said('type: bug\narea: chats\n\n'));
    expect(await adapter.labels(AT)).toStrictEqual(ok(['type: bug', 'area: chats']));
    expect(calls).toStrictEqual([
      {
        command: '/opt/gh',
        args: ['api', '--paginate', 'repos/ana/loja/labels?per_page=100', '--jq', '.[].name'],
        env: ACCOUNT_ENV,
      },
    ]);
  });

  test('[GHISS-BUS-U02] creates a label with raw fields; one that already exists is not an error', async () => {
    const { adapter, calls } = scripted(
      said('{}'),
      refused('gh: Validation Failed (HTTP 422)', '{"errors":[{"code":"already_exists"}]}'),
    );
    const label = { name: 'area: chats', color: 'c5def5', description: '@arquivo' };
    expect(await adapter.createLabel(AT, label)).toStrictEqual({ ok: true, value: undefined });
    expect(await adapter.createLabel(AT, label)).toStrictEqual({ ok: true, value: undefined });
    expect(calls[0]?.args).toStrictEqual([
      'api',
      '--method',
      'POST',
      'repos/ana/loja/labels',
      '-f',
      'name=area: chats',
      '-f',
      'color=c5def5',
      '-f',
      'description=@arquivo',
    ]);
  });

  test('[GHISS-BUS-U03] opens an issue with its labels and returns the number and the link', async () => {
    const { adapter, calls } = scripted(said('31\nhttps://github.com/ana/loja/issues/31\n'));
    const issue = {
      title: 'Chats — Fix',
      body: '### Where\n\nx',
      labels: ['type: bug', 'area: chats'],
    };
    expect(await adapter.open(AT, issue)).toStrictEqual(
      ok({ number: 31, url: 'https://github.com/ana/loja/issues/31' }),
    );
    expect(calls[0]?.args).toStrictEqual([
      'api',
      '--method',
      'POST',
      'repos/ana/loja/issues',
      '-f',
      'title=Chats — Fix',
      '-f',
      'body=### Where\n\nx',
      '-f',
      'labels[]=type: bug',
      '-f',
      'labels[]=area: chats',
      '--jq',
      '.number, .html_url',
    ]);
  });

  test('[GHISS-BUS-U04] an answer without the number and the link is a failure', async () => {
    const { adapter } = scripted(said('nada\n'));
    expect(await adapter.open(AT, { title: 't', body: 'b', labels: [] })).toStrictEqual(
      fail({ code: 'issue-failed', message: 'O gh não disse a issue: nada' }),
    );
  });

  test('[GHISS-BUS-U05] reads an issue: its labels and whether the number is a pull request; an answer without that is a failure', async () => {
    const { adapter, calls } = scripted(
      said('false\nagent: ready\npriority: low\n'),
      said('true\n'),
      said('nada\n'),
    );
    expect(await adapter.issue(AT, 7)).toStrictEqual(
      ok({ labels: ['agent: ready', 'priority: low'], pullRequest: false }),
    );
    expect(await adapter.issue(AT, 12)).toStrictEqual(ok({ labels: [], pullRequest: true }));
    expect(await adapter.issue(AT, 13)).toStrictEqual(
      fail({ code: 'issue-failed', message: 'O gh não disse a issue: nada' }),
    );
    expect(calls[0]?.args).toStrictEqual([
      'api',
      'repos/ana/loja/issues/7',
      '--jq',
      '(.pull_request != null), .labels[].name',
    ]);
  });

  test('[GHISS-BUS-U06] relabels: adds in one call and removes each label by its encoded name', async () => {
    const { adapter, calls } = scripted(said('[]'), said(''));
    const change = { add: ['agent: claimed'], remove: ['agent: ready'] };
    expect(await adapter.relabel(AT, 7, change)).toStrictEqual({ ok: true, value: undefined });
    expect(calls.map((call) => call.args)).toStrictEqual([
      [
        'api',
        '--method',
        'POST',
        'repos/ana/loja/issues/7/labels',
        '-f',
        'labels[]=agent: claimed',
      ],
      ['api', '--method', 'DELETE', 'repos/ana/loja/issues/7/labels/agent%3A%20ready'],
    ]);
  });

  test('[GHISS-BUS-U07] a failed removal stops the relabel with what GitHub said', async () => {
    const { adapter, calls } = scripted(refused('gh: Not Found (HTTP 404)'));
    expect(await adapter.relabel(AT, 7, { add: [], remove: ['a', 'b'] })).toStrictEqual(
      fail({
        code: 'issue-failed',
        message: 'O GitHub recusou (issue #7): gh: Not Found (HTTP 404)',
      }),
    );
    expect(calls.length).toBe(1);
  });

  test('[GHISS-BUS-U11] a relabel that stops midway says what it had already put and taken off', async () => {
    const { adapter, calls } = scripted(said('[]'), said(''), refused('gh: Not Found (HTTP 404)'));
    const change = {
      add: ['agent: claimed'],
      remove: ['agent: needs-human', 'area: x', 'area: y'],
    };
    expect(await adapter.relabel(AT, 7, change)).toStrictEqual(
      fail({
        code: 'issue-failed',
        message:
          'O GitHub recusou (issue #7): gh: Not Found (HTTP 404) (antes disso, já pôs agent: claimed e tirou agent: needs-human)',
      }),
    );
    expect(calls.length).toBe(3);
  });

  test('[GHISS-BUS-U08] edits only the fields given; closing says the reason', async () => {
    const url = 'https://github.com/ana/loja/issues/7';
    const { adapter, calls } = scripted(said(`${url}\n`), said(`${url}\n`), said(`${url}\n`));
    expect(await adapter.edit(AT, 7, { title: 'Novo' })).toStrictEqual(ok(url));
    expect(await adapter.edit(AT, 7, { state: 'not-planned' })).toStrictEqual(ok(url));
    expect(await adapter.edit(AT, 7, { state: 'open' })).toStrictEqual(ok(url));
    expect(calls.map((call) => call.args.slice(4, -2))).toStrictEqual([
      ['-f', 'title=Novo'],
      ['-f', 'state=closed', '-f', 'state_reason=not_planned'],
      ['-f', 'state=open'],
    ]);
  });

  test('[GHISS-BUS-U09] comments and returns the comment link', async () => {
    const url = 'https://github.com/ana/loja/issues/7#issuecomment-9';
    const { adapter, calls } = scripted(said(`${url}\n`));
    expect(await adapter.comment(AT, 7, 'Feito.')).toStrictEqual(ok(url));
    expect(calls[0]?.args).toStrictEqual([
      'api',
      '--method',
      'POST',
      'repos/ana/loja/issues/7/comments',
      '-f',
      'body=Feito.',
      '--jq',
      '.html_url',
    ]);
  });

  test('[GHISS-BUS-U10] an exhausted quota comes back as rate-limited; the runner failing comes back as it is', async () => {
    const broken = fail({ code: 'spawn-failed', message: 'Sem gh.' });
    const { adapter } = scripted(
      refused('gh: API rate limit exceeded for user (HTTP 403)'),
      broken,
    );
    expect(await adapter.comment(AT, 7, 'x')).toStrictEqual(
      fail({
        code: 'rate-limited',
        message: 'O GitHub recusou (issue #7): gh: API rate limit exceeded for user (HTTP 403)',
      }),
    );
    expect(await adapter.labels(AT)).toStrictEqual(broken);
  });
});
