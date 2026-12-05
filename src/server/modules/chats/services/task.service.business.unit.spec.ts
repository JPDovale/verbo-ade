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
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';
import { BeginService } from '../../metrics/services/begin.service';
import { StartService } from '../../metrics/services/start.service';
import { IterateService } from '../../metrics/services/iterate.service';
import { IteratingService } from '../../metrics/services/iterating.service';
import { AttributeService } from '../../metrics/services/attribute.service';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';

/** O começo, a iteração e o vínculo das execuções das métricas, sobre o mesmo registro e relógio. */
function tracking(runs: RunsRepository, clock: ClockProvider) {
  const begin = new BeginService(runs, clock);
  return {
    start: new StartService(begin, runs, clock),
    iterate: new IterateService(begin, runs, clock),
    iterating: new IteratingService(runs),
    attribute: new AttributeService(runs),
  };
}

const project = mkdtempSync(join(tmpdir(), 'verbo-task-'));
const AT = '2026-11-28T00:00:00.000Z';
afterEach(() => rmSync(project, { recursive: true, force: true }));

describe('TaskService', () => {
  test('[TASK-BUS-U01] a turn retried by evals is recorded inside the same call', async () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32)]);
    const runs = new RunsRepository(new FsAdapter(join(project, 'private')), disk, runsClock);
    const track = tracking(runs, runsClock);
    const tasks = new TaskService(
      { runs: runs, start: track.start, iterate: track.iterate, iterating: track.iterating },
      {
        execute: async (id, first, launch, observer) => {
          await first;
          observer?.evaluated([
            { name: 'Teste', passed: false, code: 1, output: 'private', error: null },
          ]);
          const next = await launch(id, 'Retry');
          assert(next.ok);
          return next.value;
        },
      },
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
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
      return Promise.resolve(ok(Promise.resolve(ok({ ok: true, text: 'private', tokens }))));
    };
    const started = await tasks.execute(
      chat.id,
      (before) => launch(chat.id, 'Start', before),
      launch,
      {
        caller: 'person',
        inherits: false,
      },
    );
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
    const runsClock = new ScriptedMock(AT, recordedIds);
    const runs = new RunsRepository(new FsAdapter(join(project, 'private')), disk, runsClock);
    const track = tracking(runs, runsClock);
    const evaluated: string[] = [];
    const tasks = new TaskService(
      { runs: runs, start: track.start, iterate: track.iterate, iterating: track.iterating },
      {
        execute: (id, first) => {
          evaluated.push(id);
          return first;
        },
      },
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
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
      return Promise.resolve(ok(Promise.resolve(reply)));
    };
    const initial = await tasks.execute(
      'person',
      (before) => {
        before?.({ ...task, id: 'person' });
        return tasks.execute(
          task.id,
          (prepare) => launch(task.id, 'Automatic delegation', prepare),
          launch,
          { caller: 'person', inherits: false },
        );
      },
      launch,
      'send',
    );
    assert(initial.ok);
    expect(await initial.value).toStrictEqual(reply);

    const url = 'https://github.com/ana/loja/pull/7';
    const next = await tasks.execute(
      task.id,
      (before) => {
        before?.(task);
        track.attribute.execute(task.id, url, true);
        return Promise.resolve(ok(Promise.resolve(reply)));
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

  test('[TASK-BUS-U03] each delegation from the person’s conversation is a new task; a message to the agent continues its own', async () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(
      AT,
      ['a', 'b', 'c', 'd'].map((char) => char.repeat(32)),
    );
    const runs = new RunsRepository(new FsAdapter(join(project, 'private')), disk, runsClock);
    const track = tracking(runs, runsClock);
    const tasks = new TaskService(
      { runs: runs, start: track.start, iterate: track.iterate, iterating: track.iterating },
      { execute: (_id, first) => first },
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
    const runtime = {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    } as const;
    const agentChat = (id: string, slug: string): Chat => ({
      id,
      title: 'private',
      project,
      createdAt: AT,
      parent: 'person',
      subject: { kind: 'agent', slug },
      runtime,
    });
    const reply = ok({ ok: true, text: 'private' });
    const run = async (
      chat: Chat,
      entry: { readonly caller: string; readonly inherits: boolean } | 'send',
    ): Promise<void> => {
      const launch: Launch = (_id, _text, before) => {
        before?.(chat);
        return Promise.resolve(ok(Promise.resolve(reply)));
      };
      const begun = await tasks.execute(
        chat.id,
        (before) => launch(chat.id, 'private', before),
        launch,
        entry,
      );
      assert(begun.ok);
      await begun.value;
    };
    await run(agentChat('first', 'polaris'), { caller: 'person', inherits: false });
    await run(agentChat('second', 'polaris'), { caller: 'person', inherits: false });
    await run(agentChat('first', 'polaris'), 'send');
    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    expect(
      report.value
        .map(({ executionId, taskId }) => [executionId, taskId])
        .toSorted(([a = ''], [b = '']) => a.localeCompare(b)),
    ).toStrictEqual([
      ['a'.repeat(32), 'a'.repeat(32)],
      ['b'.repeat(32), 'b'.repeat(32)],
      ['d'.repeat(32), 'a'.repeat(32)],
    ]);
  });

  test('[TASK-BUS-U04] the person’s turns in a worktree are iteration executions, counted from the moment the agent creates it', async () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(
      AT,
      ['1', 'a', '2', 'b'].map((char) => char.repeat(32)),
    );
    const runs = new RunsRepository(new FsAdapter(join(project, 'private')), disk, runsClock);
    const track = tracking(runs, runsClock);
    const tasks = new TaskService(
      { runs: runs, start: track.start, iterate: track.iterate, iterating: track.iterating },
      { execute: (_id, first) => first },
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
    const person: Chat = {
      id: 'person',
      title: 'private',
      project,
      createdAt: AT,
      runtime: {
        provider: 'claude-code',
        model: 'claude-opus-5-5',
        effort: 'high',
        permissionMode: 'default',
        allowedTools: [],
        disallowedTools: [],
      },
    };
    const tokens = { input: { total: 12, cacheRead: 4, cacheWrite: null }, output: 3 };
    const reply = ok({ ok: true, text: 'private', tokens });
    const launch: Launch = () => Promise.resolve(ok(Promise.resolve(reply)));
    const created = await tasks.execute(
      'person',
      (before) => {
        before?.(person);
        // A ferramenta create_worktree no meio do turno.
        track.iterate.execute(person);
        return Promise.resolve(ok(Promise.resolve(reply)));
      },
      launch,
      'send',
    );
    assert(created.ok);
    expect(await created.value).toStrictEqual(reply);
    const next = await tasks.execute(
      'person',
      (before) => {
        before?.(person);
        return Promise.resolve(ok(Promise.resolve(reply)));
      },
      launch,
      'send',
    );
    assert(next.ok);
    expect(await next.value).toStrictEqual(reply);
    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    expect(
      report.value
        .map(({ executionId, taskId, mode, calls }) => [
          executionId,
          taskId,
          mode,
          calls.map(({ agent, turns, measuredTurns }) => [agent, turns, measuredTurns]),
        ])
        .toSorted(([a = ''], [b = '']) => String(a).localeCompare(String(b))),
    ).toStrictEqual([
      ['a'.repeat(32), 'a'.repeat(32), 'iteration', [['claude-code', 1, 1]]],
      ['b'.repeat(32), 'a'.repeat(32), 'iteration', [['claude-code', 1, 1]]],
    ]);
  });
});
