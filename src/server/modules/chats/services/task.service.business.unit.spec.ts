import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Chat, Launch } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../../metrics/repositories/records.repository';
import { RunsRepository } from '../../metrics/repositories/runs.repository';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { TaskService } from './task.service';

const project = mkdtempSync(join(tmpdir(), 'verbo-task-'));
const AT = '2026-11-28T00:00:00.000Z';
afterEach(() => rmSync(project, { recursive: true, force: true }));

describe('TaskService', () => {
  test('[TASK-BUS-U01] a turn retried by evals is recorded inside the same call', async () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      new FsAdapter(join(project, 'private')),
      disk,
      new ScriptedMock(AT, ['a'.repeat(32)]),
    );
    const tasks = new TaskService(runs, {
      execute: async (id, first, launch, observer) => {
        await first;
        observer?.evaluated([
          { name: 'Teste', passed: false, code: 1, output: 'private', error: null },
        ]);
        const next = launch(id, 'Retry');
        assert(next.ok);
        return next.value;
      },
    });
    const chat: Chat = {
      id: 'chat',
      title: 'private',
      project,
      parent: 'person',
      createdAt: AT,
      subject: { kind: 'agent', slug: 'dev' },
      runtime: {
        provider: 'codex',
        model: 'gpt-6.2-sol',
        reasoningEffort: 'high',
        approvalPolicy: 'never',
        sandbox: 'workspace-write',
      },
    };
    const tokens = { input: { total: 12, cacheRead: 4, cacheWrite: null }, output: 3 };
    const launch: Launch = (_id, _text, before) => {
      before?.(chat);
      return ok(Promise.resolve(ok({ ok: true, text: 'private', tokens })));
    };
    const started = tasks.execute(chat.id, (before) => launch(chat.id, 'Start', before), launch, {
      caller: 'person',
    });
    expect(await (started.ok && started.value)).toStrictEqual({
      ok: true,
      value: { ok: true, text: 'private', tokens },
    });
    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    const [run] = report.value;
    expect(
      run?.calls.map(({ turns, measuredTurns, evals, tokens: usage }) => ({
        turns,
        measuredTurns,
        evals,
        usage,
      })),
    ).toStrictEqual([
      {
        turns: 2,
        measuredTurns: 2,
        evals: [{ passed: 0, failed: 1 }],
        usage: { input: { total: 24, cacheRead: 8, cacheWrite: null }, output: 6 },
      },
    ]);
  });

  test('[TASK-BUS-U02] a human follow-up carries over the initial message without adding agent turns', async () => {
    const disk = new FsAdapter('/');
    const recordedIds = ['b', 'a', 'c', 'd'].map((char) => char.repeat(32));
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      new FsAdapter(join(project, 'private')),
      disk,
      new ScriptedMock(AT, recordedIds),
    );
    const evaluated: string[] = [];
    const tasks = new TaskService(runs, {
      execute: (id, first) => {
        evaluated.push(id);
        return first;
      },
    });
    const task: Chat = {
      id: 'chat',
      title: 'private',
      project,
      parent: 'person',
      createdAt: AT,
      subject: { kind: 'agent', slug: 'dev' },
      runtime: {
        provider: 'codex',
        model: 'gpt-6.2-sol',
        reasoningEffort: 'high',
        approvalPolicy: 'never',
        sandbox: 'workspace-write',
      },
    };
    const reply = ok({ ok: true, text: 'private' });
    const launch: Launch = (_id, _text, before) => {
      before?.(task);
      return ok(Promise.resolve(reply));
    };
    const initial = tasks.execute(
      'person',
      (before) => {
        before?.({ ...task, id: 'person' });
        return tasks.execute(
          task.id,
          (prepare) => launch(task.id, 'Automatic delegation', prepare),
          launch,
          { caller: 'person' },
        );
      },
      launch,
      'send',
    );
    assert(initial.ok);
    expect(await initial.value).toStrictEqual(reply);

    const url = 'https://github.com/ana/loja/pull/7';
    const next = tasks.execute(
      task.id,
      (before) => {
        before?.(task);
        runs.pull(task.id, url, true);
        return ok(Promise.resolve(reply));
      },
      launch,
      'send',
    );
    assert(next.ok);
    expect(await next.value).toStrictEqual(reply);
    expect(evaluated).toStrictEqual([task.id]);

    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    const followUp = report.value.find(
      ({ previousExecutionId }) => previousExecutionId !== undefined,
    );
    expect(followUp?.previousExecutionId).toBe(recordedIds[1]);
    expect(followUp?.pullRequests[0]?.humanInteractionsBeforeOpen).toStrictEqual({
      messages: 2,
      answers: 0,
    });
  });

  test('[TASK-BUS-U03] a person’s message to a conversation that already delegated is an execution of the same task', async () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      new FsAdapter(join(project, 'private')),
      disk,
      new ScriptedMock(
        AT,
        ['a', 'b', 'c'].map((char) => char.repeat(32)),
      ),
    );
    const tasks = new TaskService(runs, { execute: (_id, first) => first });
    const runtime = {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    } as const;
    const lead: Chat = {
      id: 'lead',
      title: 'private',
      project,
      createdAt: AT,
      subject: { kind: 'agent', slug: 'polaris' },
      runtime,
    };
    const helper: Chat = {
      ...lead,
      id: 'helper',
      parent: 'lead',
      subject: { kind: 'agent', slug: 'rigel' },
    };
    const reply = ok({ ok: true, text: 'private' });
    const delegated = tasks.execute(
      helper.id,
      (before) => {
        before?.(helper);
        return ok(Promise.resolve(reply));
      },
      (_id, _text, before) => {
        before?.(helper);
        return ok(Promise.resolve(reply));
      },
      { caller: lead.id },
    );
    assert(delegated.ok);
    await delegated.value;
    const followed = tasks.execute(
      lead.id,
      (before) => {
        before?.(lead);
        return ok(Promise.resolve(reply));
      },
      (_id, _text, before) => {
        before?.(lead);
        return ok(Promise.resolve(reply));
      },
      'send',
    );
    assert(followed.ok);
    await followed.value;
    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    expect(
      report.value
        .map(({ taskId, calls }) => [taskId, calls.map(({ agent }) => agent).join()])
        .toSorted(([, a = ''], [, b = '']) => a.localeCompare(b)),
    ).toStrictEqual([
      ['a'.repeat(32), 'polaris'],
      ['a'.repeat(32), 'rigel'],
    ]);
  });
});
