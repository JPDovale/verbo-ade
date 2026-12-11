import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import {
  ScriptedMock,
  type CodeHostScript,
} from '../../../shared/providers/code-host/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PullToolsService } from './pull-tools.service';
import { AdvanceService } from './advance.service';
import { RenameService } from './rename.service';
import { ReviewToolsService } from './review-tools.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-review-tools-'));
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

/** Uma tarefa num projeto, na cópia de trabalho dela. */
const TASK: Chat = {
  id: 'busca',
  title: '',
  runtime: CLAUDE,
  createdAt: '2026-12-07T09:00:00.000Z',
  project: '/repos/loja',
  worktree: { path: '/copias/revisao', branch: 'verbo/revisao-12', from: 'main' },
};

/** O chat que revisa o pull request 12 de ana/loja, no commit abc123, com a conta ana. */
const REVIEWING: Chat = {
  ...TASK,
  review: {
    repository: 'ana/loja',
    number: 12,
    commit: 'abc123',
    login: 'ana',
    branch: 'ana/busca',
  },
};

/** O mesmo pull request vindo de um fork: sem a branch dele. */
const FORKED: Chat = {
  ...TASK,
  review: { repository: 'ana/loja', number: 12, commit: 'abc123', login: 'ana' },
};

/** As ferramentas de pull request de qualquer chat de tarefa (o dublê lê com a `github`). */
const PULL_TOOLS = [
  'push_branch',
  'open_pull_request',
  'wait_pull_request_checks',
  'github',
  'rename_branch',
];

/** As contas do GitHub desta máquina: a `maria` e a `Ana` (que revisa). */
const ACCOUNTS = [
  { id: 'maria', login: 'maria' },
  { id: 'ana-github', login: 'Ana' },
];

/** A pasta privada com as contas dadas e o GitHub do roteiro. */
function world(
  script: CodeHostScript = {},
  signed: readonly (typeof ACCOUNTS)[number][] = ACCOUNTS,
) {
  const dir = folder();
  const github = new ScriptedMock(script);
  const accounts = new AccountsRepository(new FsAdapter(dir), github);
  signed.forEach((account) => accounts.put(account));
  const git = new GitMock([]);
  git.heads.set('/copias/revisao', 'fff999');
  const transcripts = new TranscriptsRepository(new FsAdapter(folder()));
  transcripts.save(REVIEWING);
  const records = new RecordsRepository(new FsAdapter(folder()));
  const rename = new RenameService(records, git, transcripts);
  /** O que os eventos do app venceram no estado dos PRs, e o log. */
  const forgotten: string[] = [];
  const known = {
    forget: (repository: string, branch: string) => forgotten.push(`${repository}#${branch}`),
  };
  const log = new MemoryLog();
  const pulls = new PullToolsService(
    accounts,
    github,
    { rename, records },
    { known, clock: new FixedMock(), log },
  );
  return {
    home: join(dir, 'github', 'ana-github'),
    github,
    transcripts,
    tools: new ReviewToolsService(pulls, accounts, github, {
      advance: new AdvanceService(git, transcripts),
      known,
      log,
    }),
    forgotten,
    log,
  };
}

/** A ferramenta de nome dado. */
function tool(tools: readonly AppTool[], name: string): AppTool | undefined {
  return tools.find((candidate) => candidate.name === name);
}

describe('ReviewToolsService', () => {
  test('[CHRVWT-BUS-U01] a chat that reviews nothing has only the pull request tools', () => {
    const { tools } = world();
    expect(tools.execute(TASK).map((one) => one.name)).toStrictEqual(PULL_TOOLS);
  });

  test('[CHRVWT-BUS-U02] the chat that reviews a pull request also publishes the review and merges', () => {
    const { tools } = world();
    expect(tools.execute(REVIEWING).map((one) => one.name)).toStrictEqual([
      ...PULL_TOOLS,
      'review_pull_request',
      'merge_pull_request',
      'push_pull_request_branch',
    ]);
  });

  test('[CHRVWT-BUS-U03] the review goes out with the account of the reviewer, on the reviewed commit, with the line comments', async () => {
    const { tools, github, home } = world();
    const review = tool(tools.execute(REVIEWING), 'review_pull_request');
    const comments = [{ path: 'src/busca.ts', line: 7, body: 'Falta tratar a placa vazia.' }];
    expect(await review?.start({ event: 'request-changes', body: 'Quase lá.', comments })).toBe(
      'Revisão publicada no #12 como ana: https://github.com/ana/loja/pull/12#pullrequestreview-1',
    );
    expect(github.calls).toStrictEqual([
      {
        method: 'review',
        home,
        repository: 'ana/loja',
        number: 12,
        review: { event: 'request-changes', body: 'Quase lá.', commit: 'abc123', comments },
      },
    ]);
  });

  test('[CHRVWT-BUS-U04] the merge goes out with the account of the reviewer, only at the reviewed commit', async () => {
    const { tools, github, home } = world();
    const merge = tool(tools.execute(REVIEWING), 'merge_pull_request');
    expect(await merge?.start({ method: 'squash' })).toBe(
      'Merge do #12 feito (squash) como ana. Merged pull request #12',
    );
    expect(github.calls).toStrictEqual([
      {
        method: 'merge',
        home,
        repository: 'ana/loja',
        number: 12,
        merge: { method: 'squash', commit: 'abc123' },
      },
    ]);
  });

  test('[CHRVWT-BUS-U05] what the code host refuses comes back to the agent', async () => {
    const { tools } = world({
      review: fail({ code: 'review-failed', message: 'A revisão não foi publicada: 422' }),
      merge: fail({ code: 'merge-failed', message: 'O merge não foi feito: checks pendentes' }),
    });
    const all = tools.execute(REVIEWING);
    expect(await tool(all, 'review_pull_request')?.start({ event: 'approve', body: 'Ok.' })).toBe(
      'A revisão não foi publicada: 422',
    );
    expect(await tool(all, 'merge_pull_request')?.start({ method: 'merge' })).toBe(
      'O merge não foi feito: checks pendentes',
    );
  });

  test('[CHRVWT-BUS-U06] an input without the verdict or the method is answered with what is missing', async () => {
    const { tools, github } = world();
    const all = tools.execute(REVIEWING);
    expect(await tool(all, 'review_pull_request')?.start({ body: 'Ok.' })).toBe(
      'Diga o veredito (event) e o texto (body) da revisão.',
    );
    expect(await tool(all, 'merge_pull_request')?.start({ method: 'fast' })).toBe(
      'Diga como o merge entra (method: merge, squash ou rebase).',
    );
    expect(github.calls).toStrictEqual([]);
  });

  test('[CHRVWT-BUS-U07] without the account of the reviewer on this machine, there is no review nor merge', () => {
    const { tools } = world({}, [{ id: 'maria', login: 'maria' }]);
    expect(tools.execute(REVIEWING).map((one) => one.name)).toStrictEqual(PULL_TOOLS);
  });

  test('[CHRVWT-BUS-U08] push_pull_request_branch sends the copy to the branch of the pull request, as the reviewer, and its tip becomes the reviewed commit', async () => {
    const { tools, github, home, transcripts } = world();
    const all = tools.execute(REVIEWING);
    expect(await tool(all, 'push_pull_request_branch')?.start({})).toBe(
      'Commits mandados para ana/busca (#12) como ana: a ponta agora é fff999. To https://github.com/ana/loja.git',
    );
    await tool(all, 'merge_pull_request')?.start({ method: 'merge' });
    await tool(all, 'review_pull_request')?.start({ event: 'comment', body: 'Corrigido.' });
    expect(github.calls).toStrictEqual([
      {
        method: 'push',
        home,
        folder: '/copias/revisao',
        repository: 'ana/loja',
        branch: 'ana/busca',
      },
      {
        method: 'merge',
        home,
        repository: 'ana/loja',
        number: 12,
        merge: { method: 'merge', commit: 'fff999' },
      },
      {
        method: 'review',
        home,
        repository: 'ana/loja',
        number: 12,
        review: { event: 'comment', body: 'Corrigido.', commit: 'fff999', comments: [] },
      },
    ]);
    const saved = transcripts.read('busca');
    expect(saved.ok && saved.value.review?.commit).toBe('fff999');
  });

  test('[CHRVWT-BUS-U10] from a fork there is no push_pull_request_branch', () => {
    const { tools } = world();
    expect(tools.execute(FORKED).map((one) => one.name)).toStrictEqual([
      ...PULL_TOOLS,
      'review_pull_request',
      'merge_pull_request',
    ]);
  });

  test('[CHRVWT-BUS-U09] a push the code host refuses comes back to the agent, and the reviewed commit stays', async () => {
    const { tools, transcripts } = world({
      push: fail({ code: 'push-failed', message: 'O push não foi: rejected (non-fast-forward)' }),
    });
    const push = tool(tools.execute(REVIEWING), 'push_pull_request_branch');
    expect(await push?.start({})).toBe('O push não foi: rejected (non-fast-forward)');
    const saved = transcripts.read('busca');
    expect(saved.ok && saved.value.review?.commit).toBe('abc123');
  });
  test('[CHRVWT-BUS-U11] the push, the review and the merge make the pull request of the branch due once, in the state of the pull requests', async () => {
    const { tools, forgotten } = world();
    const all = tools.execute(REVIEWING);
    await tool(all, 'push_pull_request_branch')?.start({});
    await tool(all, 'review_pull_request')?.start({ event: 'approve', body: 'Bom.' });
    await tool(all, 'merge_pull_request')?.start({ method: 'squash' });
    expect(forgotten).toStrictEqual([
      'ana/loja#ana/busca',
      'ana/loja#ana/busca',
      'ana/loja#ana/busca',
    ]);
  });

  test('[CHRVWT-BUS-U12] without quota the answer says the resource and when it comes back, once, and the log keeps the warning', async () => {
    const quota = {
      code: 'rate-limited',
      message: 'O GitHub limitou a cota de GraphQL desta conta: volta às 13:00 UTC.',
    };
    const { tools, github, log, forgotten } = world({ merge: fail(quota) });
    expect(
      await tool(tools.execute(REVIEWING), 'merge_pull_request')?.start({ method: 'squash' }),
    ).toBe(quota.message);
    expect(github.calls.filter((call) => call.method === 'merge').length).toBe(1);
    expect(log.entries.map(({ level, message }) => [level, message])).toStrictEqual([
      ['warn', `merge_pull_request do #12 de ana/loja: ${quota.message}`],
    ]);
    expect(forgotten).toStrictEqual([]);
  });
});
