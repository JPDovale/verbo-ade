import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { z } from 'zod';
import { fail, ok } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as HostMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import {
  ScriptedMock as TrackerMock,
  type TrackerScript,
} from '../../../shared/providers/tracker/mocks/scripted.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { IssueToolsService } from './issue-tools.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma tarefa num projeto, na cópia de trabalho dela. */
const TASK: Chat = {
  id: 'busca',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'acceptEdits',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-28T09:00:00.000Z',
  project: '/repos/loja',
  worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'origin/develop' },
};

/** Uma ferramenta que já vinha antes (as de pull request). */
const BEFORE: AppTool = {
  name: 'open_pull_request',
  description: '',
  input: z.object({}),
  start: () => Promise.resolve(''),
};

/** A pasta privada com a conta da ana (sem ela, nenhuma), o GitHub e as issues do roteiro. */
function world(script: TrackerScript = {}, connected = true) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-issue-tools-'));
  roots.push(dir);
  const accounts = new AccountsRepository(new FsAdapter(dir), new HostMock());
  const added = connected && accounts.put({ id: 'github-t1', login: 'ana' });
  const tracker = new TrackerMock(script);
  const tools = new IssueToolsService(
    { execute: () => [BEFORE] },
    accounts,
    new HostMock(),
    tracker,
  );
  const at = { home: join(dir, 'github', 'github-t1'), repository: 'ana/loja' };
  return { tools, tracker, added, at };
}

/** Roda a ferramenta de nome dado com a entrada dada. */
function run(tools: readonly AppTool[], name: string, input: Record<string, unknown>) {
  return tools.find((tool) => tool.name === name)?.start(input);
}

const BUG = {
  title: 'Chats — Keep the draft when switching tabs',
  type: 'bug',
  priority: 'urgent',
  areas: ['chats', 'shell', 'chats'],
  where: 'The composer.',
  change: 'The draft is lost.',
  done: 'The draft survives a tab switch.',
};

describe('IssueToolsService', () => {
  test('[ISSTL-BUS-U01] a chat in a project with an account gets the four issue tools after the ones before; without a project or an account, only those', () => {
    const { tools, added } = world();
    const names = (chat: Chat) => tools.execute(chat).map((tool) => tool.name);
    expect(added).toStrictEqual(ok({ id: 'github-t1', login: 'ana' }));
    expect(names(TASK)).toStrictEqual([
      'open_pull_request',
      'create_issue',
      'update_issue',
      'comment_issue',
      'close_issue',
    ]);
    expect(names({ ...TASK, project: undefined, worktree: undefined })).toStrictEqual([
      'open_pull_request',
    ]);
    expect(
      world({}, false)
        .tools.execute(TASK)
        .map((tool) => tool.name),
    ).toStrictEqual(['open_pull_request']);
  });

  test('[ISSTL-BUS-U02] create_issue writes the form sections, creates the missing labels with their colors and opens the issue', async () => {
    const { tools, tracker, at } = world({ labels: ok(['type: bug', 'area: chats']) });
    const answer = await run(tools.execute(TASK), 'create_issue', { ...BUG, origin: 'PR #25' });
    expect(answer).toBe(
      'Issue #31 aberta (type: bug, priority: urgent, area: chats, area: shell): https://github.com/ana/loja/issues/31',
    );
    expect(tracker.calls).toStrictEqual([
      { method: 'labels', at },
      {
        method: 'createLabel',
        at,
        label: { name: 'priority: urgent', color: 'b60205', description: 'Before anything else' },
      },
      {
        method: 'createLabel',
        at,
        label: { name: 'area: shell', color: 'c5def5', description: '' },
      },
      {
        method: 'open',
        at,
        issue: {
          title: 'Chats — Keep the draft when switching tabs',
          body: '### Where\n\nThe composer.\n\n### Problem\n\nThe draft is lost.\n\n### Done when\n\nThe draft survives a tab switch.\n\n### Origin\n\nPR #25',
          labels: ['type: bug', 'priority: urgent', 'area: chats', 'area: shell'],
        },
      },
    ]);
  });

  test('[ISSTL-BUS-U03] a feature says what changes; an area outside kebab-case is refused before GitHub', async () => {
    const { tools, tracker } = world({
      labels: ok(['type: feature', 'priority: low', 'area: chats']),
    });
    const feature = { ...BUG, type: 'feature', priority: 'low', areas: ['chats'] };
    await run(tools.execute(TASK), 'create_issue', feature);
    expect(tracker.calls.at(-1)).toStrictEqual({
      method: 'open',
      at: tracker.calls[0]?.at,
      issue: {
        title: BUG.title,
        body: '### Where\n\nThe composer.\n\n### What changes\n\nThe draft is lost.\n\n### Done when\n\nThe draft survives a tab switch.',
        labels: ['type: feature', 'priority: low', 'area: chats'],
      },
    });
    const wrong = await run(tools.execute(TASK), 'create_issue', { ...BUG, areas: ['Chats'] });
    expect(wrong).toBe(
      'Diga o título, o tipo, a prioridade, ao menos uma área, onde, o que muda e quando está pronto.',
    );
    expect(tracker.calls.length).toBe(2);
  });

  test('[ISSTL-BUS-U04] update_issue swaps the type, the priority and the queue state, adds and removes areas, and edits the title', async () => {
    const current = ['type: bug', 'priority: low', 'agent: ready', 'area: chats'];
    const { tools, tracker, at } = world({ labelsOf: ok(current), labels: ok(['agent: claimed']) });
    const answer = await run(tools.execute(TASK), 'update_issue', {
      number: 7,
      title: 'Chats — New title',
      type: 'bug',
      priority: 'urgent',
      agent: 'claimed',
      addAreas: ['shell'],
      removeAreas: ['chats', 'rooms'],
    });
    expect(answer).toBe(
      'Issue #7: pôs priority: urgent, agent: claimed, area: shell; tirou priority: low, agent: ready, area: chats; título ou texto mudou: https://github.com/ana/loja/issues/7',
    );
    expect(tracker.calls.slice(-2)).toStrictEqual([
      {
        method: 'relabel',
        at,
        number: 7,
        change: {
          add: ['priority: urgent', 'agent: claimed', 'area: shell'],
          remove: ['priority: low', 'agent: ready', 'area: chats'],
        },
      },
      { method: 'edit', at, number: 7, change: { title: 'Chats — New title' } },
    ]);
  });

  test('[ISSTL-BUS-U05] agent none takes the queue state off; with nothing to change, GitHub is only read', async () => {
    const { tools, tracker, at } = world({ labelsOf: ok(['agent: needs-human']) });
    expect(await run(tools.execute(TASK), 'update_issue', { number: 7, agent: 'none' })).toBe(
      'Issue #7: pôs nada; tirou agent: needs-human.',
    );
    expect(tracker.calls.at(-1)).toStrictEqual({
      method: 'relabel',
      at,
      number: 7,
      change: { add: [], remove: ['agent: needs-human'] },
    });
    const quiet = world({ labelsOf: ok(['agent: needs-human']) });
    await run(quiet.tools.execute(TASK), 'update_issue', { number: 7, agent: 'needs-human' });
    expect(quiet.tracker.calls).toStrictEqual([{ method: 'labelsOf', at: quiet.at, number: 7 }]);
  });

  test('[ISSTL-BUS-U06] close_issue comments the resolution and closes with the reason; a failed comment does not close', async () => {
    const { tools, tracker, at } = world();
    const input = { number: 7, reason: 'not-planned', resolution: 'Duplicate of #3.' };
    expect(await run(tools.execute(TASK), 'close_issue', input)).toBe(
      'Issue #7 fechada (not-planned): https://github.com/ana/loja/issues/7',
    );
    expect(tracker.calls).toStrictEqual([
      { method: 'comment', at, number: 7, body: 'Duplicate of #3.' },
      { method: 'edit', at, number: 7, change: { state: 'not-planned' } },
    ]);
    const broken = world({ comment: fail({ code: 'rate-limited', message: 'Sem cota.' }) });
    expect(await run(broken.tools.execute(TASK), 'close_issue', input)).toBe('Sem cota.');
    expect(broken.tracker.calls.length).toBe(1);
  });

  test('[ISSTL-BUS-U07] comment_issue returns the comment link; a failure to read the labels comes back as it is', async () => {
    const { tools } = world();
    expect(await run(tools.execute(TASK), 'comment_issue', { number: 7, body: 'Claimed.' })).toBe(
      'Comentário na issue #7: https://github.com/ana/loja/issues/7#issuecomment-1',
    );
    const broken = world({ labels: fail({ code: 'issue-failed', message: 'Recusado.' }) });
    expect(await run(broken.tools.execute(TASK), 'create_issue', BUG)).toBe('Recusado.');
  });
});
