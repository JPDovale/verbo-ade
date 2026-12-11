import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import {
  ScriptedMock,
  type CodeHostScript,
} from '../../../shared/providers/code-host/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { TranscriptsRepository } from '../../chats/repositories/transcripts.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RenameService } from './rename.service';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { PullToolsService } from './pull-tools.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-github-tools-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** Uma tarefa num projeto, na cópia de trabalho dela (a branch verbo/busca, saída de origin/develop). */
const TASK: Chat = {
  id: 'busca',
  title: '',
  runtime: CLAUDE,
  createdAt: '2026-11-28T09:00:00.000Z',
  project: '/repos/loja',
  worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'origin/develop' },
};

/** Uma pasta privada com a conta do GitHub da ana (sem ela, nenhuma) e o GitHub do roteiro. */
function world(script: CodeHostScript = {}, connected = true) {
  const dir = folder();
  const accounts = new AccountsRepository(new FsAdapter(dir), new ScriptedMock());
  const added = connected && accounts.put({ id: 'github-t1', login: 'ana' });
  const github = new ScriptedMock(script);
  // A cópia da tarefa, registrada como um sandbox, num repositório que conhece develop e main.
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put({
    id: 'busca-t1',
    project: '/repos/loja',
    name: 'Busca',
    path: '/copias/busca',
    from: 'origin/develop',
    branch: 'verbo/busca',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-28T09:00:00.000Z',
    kind: 'task',
  });
  const git = new GitMock(['/repos/loja', '/copias/busca'], 'Ana', {
    all: ['develop', 'main', 'verbo/busca'],
    current: 'verbo/busca',
  });
  const rename = new RenameService(
    records,
    git,
    new TranscriptsRepository(new FsAdapter(folder())),
  );
  /** O que os eventos do app venceram no estado dos PRs, e o log. */
  const forgotten: string[] = [];
  const log = new MemoryLog();
  return {
    dir,
    home: join(dir, 'github', 'github-t1'),
    github,
    git,
    records,
    added,
    forgotten,
    log,
    tools: new PullToolsService(
      accounts,
      github,
      { rename, records },
      {
        known: {
          forget: (repository: string, branch: string) => forgotten.push(`${repository}#${branch}`),
        },
        clock: new FixedMock(),
        log,
      },
    ),
  };
}

/** A ferramenta de nome dado. */
function tool(tools: readonly AppTool[], name: string): AppTool | undefined {
  return tools.find((candidate) => candidate.name === name);
}

const PASS = {
  name: 'unit',
  workflow: 'CI',
  bucket: 'pass',
  link: 'https://github.com/ana/loja/actions/runs/11/job/1',
} as const;
const FAIL = {
  name: 'e2e',
  workflow: 'CI',
  bucket: 'fail',
  link: 'https://github.com/ana/loja/actions/runs/12/job/2',
} as const;
const PENDING = { ...FAIL, bucket: 'pending' } as const;

describe('PullToolsService', () => {
  test('[GHTOOL-BUS-U01] a chat in a project, with a GitHub account, gets push, pull request, checks, read and rename; outside a project or without an account, none', () => {
    const { tools } = world();
    const free: Chat = { ...TASK, id: 'livre', project: undefined, worktree: undefined };
    expect(tools.execute(TASK).map((candidate) => candidate.name)).toStrictEqual([
      'push_branch',
      'open_pull_request',
      'wait_pull_request_checks',
      'github',
      'rename_branch',
    ]);
    expect(
      tools.execute({ ...TASK, worktree: undefined }).map((candidate) => candidate.name),
    ).toStrictEqual([
      'push_branch',
      'open_pull_request',
      'wait_pull_request_checks',
      'github',
      'rename_branch',
    ]);
    expect(tool(tools.execute(TASK), 'open_pull_request')?.description).toBe(
      'Manda a branch em que você trabalha e abre o pull request dela para develop, com a conta ana do GitHub. Commite tudo antes: com mudanças sem commit, ele recusa. Se a branch já tem um pull request, devolve o que existe. O merge fica com a pessoa.',
    );
    expect(tools.execute(free)).toStrictEqual([]);
    expect(world({}, false).tools.execute(TASK)).toStrictEqual([]);
  });

  test('[GHTOOL-BUS-U02] push_branch sends the branch of the copy to the repository of the origin, as the account', async () => {
    const { tools, github, home } = world({
      checkout: ok({
        branch: 'verbo/busca',
        origin: 'git@github.com:ana/loja.git',
        dirty: [' M a.ts'],
      }),
    });
    expect(await tool(tools.execute(TASK), 'push_branch')?.start({})).toBe(
      'Branch verbo/busca enviada para ana/loja, como ana. 1 mudança(s) sem commit ficaram de fora.',
    );
    expect(github.calls).toStrictEqual([
      { method: 'checkout', folder: '/copias/busca' },
      {
        method: 'push',
        home,
        folder: '/copias/busca',
        repository: 'ana/loja',
        branch: 'verbo/busca',
      },
    ]);
  });

  test('[GHTOOL-BUS-U03] nothing goes to the base, main, master or a detached HEAD, nor out of GitHub', async () => {
    const onBase = world({
      checkout: ok({ branch: 'develop', origin: 'https://github.com/ana/loja', dirty: [] }),
    });
    const onMain = world({
      checkout: ok({ branch: 'main', origin: 'https://github.com/ana/loja.git', dirty: [] }),
    });
    const loose = world({
      checkout: ok({ branch: null, origin: 'https://github.com/ana/loja.git', dirty: [] }),
    });
    const elsewhere = world({
      checkout: ok({ branch: 'verbo/busca', origin: 'https://gitlab.com/ana/loja.git', dirty: [] }),
    });
    const broken = world({ checkout: fail({ code: 'not-a-repository', message: 'Não é git.' }) });
    expect(await tool(onBase.tools.execute(TASK), 'push_branch')?.start({})).toBe(
      'A branch develop é a base: trabalhe numa branch própria antes de mandar.',
    );
    expect(
      await tool(onMain.tools.execute({ ...TASK, worktree: undefined }), 'push_branch')?.start({}),
    ).toBe('A branch main é a base: trabalhe numa branch própria antes de mandar.');
    expect(await tool(loose.tools.execute(TASK), 'push_branch')?.start({})).toBe(
      'A pasta está com o HEAD solto: crie uma branch para o trabalho antes.',
    );
    expect(await tool(elsewhere.tools.execute(TASK), 'push_branch')?.start({})).toBe(
      'O origin desta pasta (https://gitlab.com/ana/loja.git) não é um repositório do GitHub.',
    );
    expect(await tool(broken.tools.execute(TASK), 'push_branch')?.start({})).toBe('Não é git.');
    expect(onBase.github.calls.some((call) => call.method === 'push')).toBe(false);
  });

  test('[GHTOOL-BUS-U04] open_pull_request pushes and opens it for the base of the task; a refused push says why', async () => {
    const { tools, github, home } = world();
    const opened = await tool(tools.execute(TASK), 'open_pull_request')?.start({
      title: 'Busca por CEP',
      body: 'Aceita CEP com e sem traço.',
      draft: true,
    });
    expect(opened).toBe(
      'Pull request de verbo/busca para develop: https://github.com/ana/loja/pull/7',
    );
    expect(github.calls.slice(1)).toStrictEqual([
      {
        method: 'push',
        home,
        folder: '/copias/busca',
        repository: 'ana/loja',
        branch: 'verbo/busca',
      },
      {
        method: 'open',
        home,
        pull: {
          repository: 'ana/loja',
          head: 'verbo/busca',
          base: 'develop',
          title: 'Busca por CEP',
          body: 'Aceita CEP com e sem traço.',
          draft: true,
        },
      },
    ]);
    const rejected = world({
      push: fail({ code: 'push-failed', message: 'O push não foi: rejected' }),
    });
    expect(
      await tool(rejected.tools.execute(TASK), 'open_pull_request')?.start({
        title: 'T',
        body: '',
      }),
    ).toBe('O push não foi: rejected');
  });

  test('[GHTOOL-BUS-U05] with changes not committed, or without a title, no pull request; a refused one says why', async () => {
    const dirty = world({
      checkout: ok({
        branch: 'verbo/busca',
        origin: 'https://github.com/ana/loja.git',
        dirty: [' M a.ts', '?? b.ts'],
      }),
    });
    expect(
      await tool(dirty.tools.execute(TASK), 'open_pull_request')?.start({ title: 'T', body: '' }),
    ).toBe(
      'Há mudanças sem commit: commite (ou descarte) antes de abrir o pull request.\n M a.ts\n?? b.ts',
    );
    expect(await tool(dirty.tools.execute(TASK), 'open_pull_request')?.start({ body: '' })).toBe(
      'Diga o título (title) e o texto (body) do pull request.',
    );
    const refused = world({
      open: fail({
        code: 'pull-request-failed',
        message: 'O pull request não abriu: sem commits.',
      }),
    });
    expect(
      await tool(
        refused.tools.execute({ ...TASK, worktree: undefined }),
        'open_pull_request',
      )?.start({ title: 'T', body: '' }),
    ).toBe('O pull request não abriu: sem commits.');
    expect(refused.github.calls.at(-1)).toStrictEqual({
      method: 'open',
      home: refused.home,
      pull: {
        repository: 'ana/loja',
        head: 'verbo/busca',
        base: null,
        title: 'T',
        body: '',
        draft: false,
      },
    });
  });

  test('[GHTOOL-BUS-U06] wait_pull_request_checks waits while any is pending, then brings the log of the runs that failed', async () => {
    const { tools, github } = world({
      checks: [ok([]), ok([PASS, PENDING]), ok([PASS, FAIL, { ...FAIL, name: 'lint' }])],
      failedLog: ok('e2e\tRun tests\tFAIL login.spec.ts\n'),
    });
    expect(await tool(tools.execute(TASK), 'wait_pull_request_checks')?.start({})).toBe(
      [
        'Os checks de verbo/busca terminaram com falha:',
        [
          '- unit (CI): pass — https://github.com/ana/loja/actions/runs/11/job/1',
          '- e2e (CI): fail — https://github.com/ana/loja/actions/runs/12/job/2',
          '- lint (CI): fail — https://github.com/ana/loja/actions/runs/12/job/2',
        ].join('\n'),
        'Log da execução 12 (os passos que falharam):\n```\ne2e\tRun tests\tFAIL login.spec.ts\n```',
      ].join('\n\n'),
    );
    expect(github.calls.map((call) => call.method)).toStrictEqual([
      'checkout',
      'checks',
      'pause',
      'checks',
      'pause',
      'checks',
      'failedLog',
    ]);
  });

  test('[GHTOOL-BUS-U07] checks that pass say so; none at all gives up; past the time, the ones still running', async () => {
    const passed = world({ checks: [ok([PASS])] });
    const silent = world({ checks: [ok([])] });
    const slow = world({ checks: [ok([PENDING])] });
    expect(
      await tool(passed.tools.execute(TASK), 'wait_pull_request_checks')?.start({
        timeoutMinutes: 5,
      }),
    ).toBe(
      'Os checks de verbo/busca passaram:\n\n- unit (CI): pass — https://github.com/ana/loja/actions/runs/11/job/1',
    );
    expect(await tool(silent.tools.execute(TASK), 'wait_pull_request_checks')?.start({})).toBe(
      'Nenhum check apareceu no pull request de verbo/busca em ana/loja: o repositório pode não ter CI para ele.',
    );
    expect(
      await tool(slow.tools.execute(TASK), 'wait_pull_request_checks')?.start({
        timeoutMinutes: 1,
      }),
    ).toBe(
      'Os checks de verbo/busca ainda rodam depois de 1 min:\n- e2e (CI): pending — https://github.com/ana/loja/actions/runs/12/job/2',
    );
    expect(slow.github.calls.filter((call) => call.method === 'checks').length).toBe(3);
  });

  test('[GHTOOL-BUS-U08] the read tool has the name and the program the code host declares, and runs the command as the adapter readies it', async () => {
    const { tools, github } = world({
      read: ok('#7 Busca por CEP\n'),
      readable: ok(['pr', 'view', '7', '--repo', 'ana/loja']),
    });
    const read = tool(tools.execute(TASK), 'github');
    expect(read?.description).toBe(
      'Roda um comando do gh que só lê, com a conta ana do GitHub, no repositório desta pasta: gh pr view e gh api (só GET). Para ler comentários, issues, logs de CI e o que mais o GitHub souber.',
    );
    expect(await read?.start({ args: ['pr', 'view', '7'] })).toBe('#7 Busca por CEP');
    expect(github.calls.filter((call) => call.method === 'read')).toStrictEqual([
      { method: 'read', args: ['pr', 'view', '7', '--repo', 'ana/loja'] },
    ]);
  });

  test('[GHTOOL-BUS-U09] the read tool says why the adapter refuses a command, and when the program fails or writes nothing', async () => {
    const refusal = { code: 'not-read-only', message: 'gh pr só aceita, aqui, view.' };
    const refused = world({ readable: fail(refusal) });
    const read = tool(refused.tools.execute(TASK), 'github');
    expect(await read?.start({ args: ['pr', 'merge', '7'] })).toBe('gh pr só aceita, aqui, view.');
    expect(refused.github.calls.some((call) => call.method === 'read')).toBe(false);
    expect(await read?.start({})).toBe('Diga os argumentos do gh em args.');
    const failing = world({ read: fail({ code: 'gh-failed', message: 'no pull requests found' }) });
    expect(await tool(failing.tools.execute(TASK), 'github')?.start({ args: ['pr', 'list'] })).toBe(
      'O gh falhou: no pull requests found',
    );
    const quiet = world({ read: ok('  \n') });
    expect(
      await tool(quiet.tools.execute(TASK), 'github')?.start({
        args: ['issue', 'list', '-R', 'ana/outra'],
      }),
    ).toBe('O gh não escreveu nada.');
    expect(quiet.github.calls.at(-1)).toStrictEqual({
      method: 'read',
      args: ['issue', 'list', '-R', 'ana/outra'],
    });
  });

  test('[GHTOOL-BUS-U10] rename_branch renames the branch of the copy when the name is not on GitHub yet', async () => {
    const { github, git, records, tools } = world({
      checkout: ok({ branch: 'verbo/busca', dirty: [], origin: 'git@github.com:ana/loja.git' }),
      read: fail({ code: 'gh-failed', message: 'gh: Branch not found (HTTP 404)' }),
    });
    expect(
      await tool(tools.execute(TASK), 'rename_branch')?.start({ name: 'hunter/delete-vehicle' }),
    ).toBe('Branch verbo/busca renomeada para hunter/delete-vehicle.');
    expect(github.calls.at(-1)).toStrictEqual({
      method: 'read',
      args: ['api', 'repos/ana/loja/branches/hunter%2Fdelete-vehicle'],
    });
    expect(git.renames).toStrictEqual([{ path: '/copias/busca', name: 'hunter/delete-vehicle' }]);
    expect(records.get('busca-t1').ok && records.get('busca-t1')).toStrictEqual({
      ok: true,
      value: {
        id: 'busca-t1',
        project: '/repos/loja',
        name: 'Busca',
        path: '/copias/busca',
        from: 'origin/develop',
        branch: 'hunter/delete-vehicle',
        ports: {},
        open: null,
        prepared: false,
        created: '2026-11-28T09:00:00.000Z',
        kind: 'task',
      },
    });
  });

  test('[GHTOOL-BUS-U11] rename_branch refuses a name already on GitHub, the base, or one the repository has', async () => {
    const onGithub = world({
      checkout: ok({ branch: 'verbo/busca', dirty: [], origin: 'git@github.com:ana/loja.git' }),
      read: ok('{"name":"edit-pack"}'),
    });
    expect(
      await tool(onGithub.tools.execute(TASK), 'rename_branch')?.start({ name: 'edit-pack' }),
    ).toBe('A branch edit-pack já existe em ana/loja: escolha outro nome.');
    expect(onGithub.git.renames).toStrictEqual([]);
    const local = world({
      checkout: ok({ branch: 'verbo/busca', dirty: [], origin: 'git@github.com:ana/loja.git' }),
      read: fail({ code: 'gh-failed', message: 'HTTP 404' }),
    });
    const rename = tool(local.tools.execute(TASK), 'rename_branch');
    expect(await rename?.start({ name: 'develop' })).toBe(
      'develop não serve de nome: use uma branch válida que não seja a base (develop), main nem master.',
    );
    expect(await rename?.start({ name: 'main' })).toBe(
      'main não serve de nome: use uma branch válida que não seja a base (develop), main nem master.',
    );
    expect(await rename?.start({ name: 'verbo/busca' })).toBe(
      "fatal: a branch named 'verbo/busca' already exists",
    );
    expect(await rename?.start({})).toBe('Diga o nome novo da branch (name).');
    expect(local.git.renames).toStrictEqual([]);
  });

  test('[GHTOOL-BUS-U12] a chat on the project folder works on the sandbox it gave in path: renames its branch and opens its pull request for the base of the sandbox', async () => {
    const { github, git, home, tools } = world({
      checkout: ok({ branch: 'verbo/busca', dirty: [], origin: 'git@github.com:ana/loja.git' }),
      read: fail({ code: 'gh-failed', message: 'HTTP 404' }),
    });
    const project = tools.execute({ ...TASK, worktree: undefined });
    expect(await tool(project, 'rename_branch')?.start({ name: 'search-by-zip' })).toBe(
      '/repos/loja não é a cópia de trabalho de um sandbox.',
    );
    expect(
      await tool(project, 'rename_branch')?.start({ name: 'search-by-zip', path: '/copias/busca' }),
    ).toBe('Branch verbo/busca renomeada para search-by-zip.');
    expect(git.renames).toStrictEqual([{ path: '/copias/busca', name: 'search-by-zip' }]);
    github.calls.splice(0);
    await tool(project, 'open_pull_request')?.start({
      title: 'Busca por CEP',
      body: '',
      path: '/copias/busca',
    });
    expect(github.calls).toStrictEqual([
      { method: 'checkout', folder: '/copias/busca' },
      {
        method: 'push',
        home,
        folder: '/copias/busca',
        repository: 'ana/loja',
        branch: 'verbo/busca',
      },
      {
        method: 'open',
        home,
        pull: {
          repository: 'ana/loja',
          head: 'verbo/busca',
          base: 'develop',
          title: 'Busca por CEP',
          body: '',
          draft: false,
        },
      },
    ]);
  });
  test('[GHTOOL-BUS-U13] push_branch and open_pull_request make the pull request of the branch due once, in the state of the pull requests', async () => {
    const { tools, forgotten } = world();
    await tool(tools.execute(TASK), 'push_branch')?.start({});
    await tool(tools.execute(TASK), 'open_pull_request')?.start({ title: 'Busca', body: 'Feito.' });
    expect(forgotten).toStrictEqual(['ana/loja#verbo/busca', 'ana/loja#verbo/busca']);
  });

  test('[GHTOOL-BUS-U14] wait_pull_request_checks looks at 30 s, 60 s, 2 and 4 minutes and then every 5 while nothing changes, and back to 30 s when a check ends', async () => {
    const two = [PENDING, { ...PENDING, name: 'lint' }];
    const one = [PASS, { ...PENDING, name: 'lint' }];
    const { tools, github } = world({
      checks: [ok(two), ok(two), ok(two), ok(two), ok(two), ok(one), ok(one), ok([PASS, PASS])],
    });
    await tool(tools.execute(TASK), 'wait_pull_request_checks')?.start({});
    expect(github.calls.filter((call) => call.method === 'pause')).toStrictEqual(
      [30_000, 60_000, 120_000, 240_000, 300_000, 30_000, 60_000].map((ms) => ({
        method: 'pause',
        ms,
      })),
    );
  });

  test('[GHTOOL-BUS-U15] three waits on the same branch and account share each read of the checks', async () => {
    const { tools, github } = world({ checks: [ok([PENDING]), ok([PENDING]), ok([PASS])] });
    const wait = tool(tools.execute(TASK), 'wait_pull_request_checks');
    const answers = await Promise.all([wait?.start({}), wait?.start({}), wait?.start({})]);
    const passed =
      'Os checks de verbo/busca passaram:\n\n- unit (CI): pass — https://github.com/ana/loja/actions/runs/11/job/1';
    expect(answers).toStrictEqual([passed, passed, passed]);
    expect(github.calls.filter((call) => call.method === 'checks').length).toBe(3);
  });

  test('[GHTOOL-BUS-U16] without quota the wait answers at once with the last checks and when it comes back, and the log keeps the warning', async () => {
    const quota = {
      code: 'quota-low',
      message: 'A cota de GraphQL do GitHub desta conta está no limite do app: volta às 13:00 UTC.',
    };
    const first = world({ checks: [fail(quota)] });
    expect(await tool(first.tools.execute(TASK), 'wait_pull_request_checks')?.start({})).toBe(
      quota.message,
    );
    expect(first.github.calls.some((call) => call.method === 'pause')).toBe(false);
    const later = world({ checks: [ok([PENDING]), fail(quota)] });
    expect(await tool(later.tools.execute(TASK), 'wait_pull_request_checks')?.start({})).toBe(
      `${quota.message}\nOs últimos checks de verbo/busca:\n- e2e (CI): pending — https://github.com/ana/loja/actions/runs/12/job/2`,
    );
    expect(later.log.entries.map(({ level, message }) => [level, message])).toStrictEqual([
      ['warn', `wait_pull_request_checks de verbo/busca: ${quota.message}`],
    ]);
  });
});
