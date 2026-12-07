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
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PullToolsService } from './pull-tools.service';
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
  const rename = new RenameService(
    new RecordsRepository(new FsAdapter(folder())),
    new GitMock([]),
    new TranscriptsRepository(new FsAdapter(folder())),
  );
  const pulls = new PullToolsService(accounts, github, rename);
  return {
    home: join(dir, 'github', 'ana-github'),
    github,
    tools: new ReviewToolsService(pulls, accounts, github),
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
});
