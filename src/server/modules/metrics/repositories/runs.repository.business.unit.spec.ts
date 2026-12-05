import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RecordsRepository } from './records.repository';
import { RunsRepository } from './runs.repository';

const AT = '2026-11-28T00:00:00.000Z';
const ID = 'a'.repeat(32);
const URL = 'https://github.com/ana/loja/pull/7';
const roots: string[] = [];

function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'verbo-metrics-'));
  roots.push(path);
  return path;
}

afterEach(() => roots.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

function chatFor(project: string, id: string, slug: string): Chat {
  return {
    id,
    project,
    title: 'private task',
    createdAt: AT,
    parent: 'private-chat',
    subject: { kind: 'agent', slug },
    runtime: {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    },
  };
}

/** A conversa da pessoa com o modelo (sem agente, sem quem delegou), no projeto. */
function personFor(project: string): Chat {
  return {
    id: 'person',
    project,
    title: 'iterating',
    createdAt: AT,
    runtime: chatFor(project, 'person', 'human').runtime,
  };
}

const COPY = { path: '/copias/filtro', branch: 'verbo/filtro', from: 'main' };
const ONE = '1'.repeat(32);
const TWO = '2'.repeat(32);
const THREE = '3'.repeat(32);
const FOUR = '4'.repeat(32);
const [A, B, C, D] = ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32), 'd'.repeat(32)] as const;

/** Cada execução do projeto: o id, a tarefa, como andou e os agentes das chamadas. */
function shapeOf(records: RecordsRepository, project: string): unknown[] {
  const report = records.runs(project);
  assert(report.ok);
  return report.value
    .map(({ executionId, taskId, mode, calls }) => [
      executionId,
      taskId,
      mode ?? 'flow',
      calls.map(({ agent }) => agent),
    ])
    .toSorted(([a = ''], [b = '']) => String(a).localeCompare(String(b)));
}

describe('RunsRepository', () => {
  test('[RUNS0-BUS-U01] checkpoints survive restart and publish the complete call tree once', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    const reader = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(privateFiles, disk, new ScriptedMock(AT, [ID]));
    runs.start(chatFor(project, 'private-parent', 'polaris'), 'private-chat');
    runs.start(chatFor(project, 'private-child', 'rigel'), 'private-parent');
    runs.turn('private-child', {
      input: { total: 90, cacheRead: 25, cacheWrite: null },
      output: 8,
    });
    runs.pull('private-child', URL, true);
    runs.pull('private-parent', URL, false);
    runs.finish('private-parent', 'succeeded');
    expect(reader.runs(project)).toStrictEqual({ ok: true, value: [] });

    const restored = new RunsRepository(privateFiles, disk, new ScriptedMock(AT, []));
    expect(restored.restore()).toStrictEqual({ ok: true, value: 1 });
    restored.interruptExcept(['private-child']);
    restored.turn('private-child', {
      input: { total: 30, cacheRead: 10, cacheWrite: 5 },
      output: 2,
    });
    restored.evals('private-child', [{ passed: false }, { passed: true }]);
    restored.finish('private-child', 'failed');
    expect(restored.flush()).toStrictEqual({ ok: true, value: 0 });

    const report = reader.runs(project);
    assert(report.ok);
    const [run] = report.value;
    expect(
      run?.calls.map(({ id, parentId, agent, status, tokens, evals }) => [
        id,
        parentId,
        agent,
        status,
        tokens,
        evals,
      ]),
    ).toStrictEqual([
      [1, null, 'polaris', 'succeeded', null, []],
      [
        2,
        1,
        'rigel',
        'failed',
        { input: { total: 120, cacheRead: 35, cacheWrite: null }, output: 10 },
        [{ passed: 1, failed: 1 }],
      ],
    ]);
    expect(run?.pullRequests).toStrictEqual([{ url: URL, callId: 2, openedByAgent: true }]);
    const raw = readFileSync(join(project, `.verbo/metrics/runs/2026/11/28/${ID}.json`), 'utf8');
    expect(raw.includes('private')).toBe(false);
  });

  test('[RUNS0-BUS-U02] each confirmed PR freezes the human interactions in its task', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    const person = 'person';
    const lead = 'lead';
    const child = 'child';
    const other = 'https://github.com/ana/loja/pull/8';
    const existing = 'https://github.com/ana/loja/pull/9';
    const recordedIds = ['b', 'c', 'a', 'd', 'e'].map((char) => char.repeat(32));
    const runs = new RunsRepository(privateFiles, disk, new ScriptedMock(AT, recordedIds));
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    runs.humanStart(chatFor(project, person, 'human'));
    runs.humanAnswer(person);
    runs.start(chatFor(project, lead, 'polaris'), person);
    runs.start(chatFor(project, child, 'rigel'), lead);
    runs.humanAnswer(person);
    runs.humanAnswer(child);
    runs.pull(child, URL, false);
    expect(runs.pull(child, URL, true)).toStrictEqual({ messages: 1, answers: 3 });

    const resumed = new RunsRepository(privateFiles, disk, new ScriptedMock(AT, ['f'.repeat(32)]));
    expect(resumed.restore()).toStrictEqual({ ok: true, value: 1 });
    resumed.interruptExcept([person, lead, child]);
    resumed.humanAnswer(child);
    expect(resumed.pull(lead, URL, true)).toStrictEqual({ messages: 1, answers: 3 });
    expect(resumed.pull(child, other, true)).toStrictEqual({ messages: 1, answers: 4 });
    expect(resumed.pull(child, existing, false)).toBeUndefined();
    resumed.finish(lead, 'succeeded');
    resumed.finish(child, 'succeeded');

    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    expect(report.value[0]?.pullRequests).toStrictEqual([
      {
        url: URL,
        callId: 2,
        openedByAgent: true,
        humanInteractionsBeforeOpen: { messages: 1, answers: 3 },
      },
      {
        url: other,
        callId: 2,
        openedByAgent: true,
        humanInteractionsBeforeOpen: { messages: 1, answers: 4 },
      },
      { url: existing, callId: 2, openedByAgent: false },
    ]);
    const raw = readFileSync(join(project, `.verbo/metrics/runs/2026/11/28/${ID}.json`), 'utf8');
    expect(raw.includes('b'.repeat(32))).toBe(false);
  });

  test('[RUNS0-BUS-U03] the whole agent flow of a conversation is one task, even delegated again after a pause', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const reader = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      new FsAdapter(folder()),
      disk,
      new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32)]),
    );
    const lead = { ...chatFor(project, 'lead', 'polaris'), parent: 'person' };
    const helper = { ...chatFor(project, 'helper', 'rigel'), parent: 'lead' };
    runs.start(lead, 'person');
    runs.finish('lead', 'succeeded');
    runs.start(helper, 'lead');
    runs.finish('helper', 'succeeded');
    const other = { ...chatFor(project, 'alone', 'sirius'), parent: 'someone-else' };
    runs.start(other, 'someone-else');
    runs.finish('alone', 'succeeded');
    const report = reader.runs(project);
    assert(report.ok);
    expect(
      report.value
        .map(({ executionId, taskId }) => [executionId, taskId])
        .toSorted(([a = ''], [b = '']) => a.localeCompare(b)),
    ).toStrictEqual([
      ['a'.repeat(32), 'a'.repeat(32)],
      ['b'.repeat(32), 'a'.repeat(32)],
      ['c'.repeat(32), 'c'.repeat(32)],
    ]);
  });

  test('[RUNS0-BUS-U04] each delegation from the person is its own task, even if their chat was tied to an old one', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    privateFiles.publish('metrics/flows/person.json', JSON.stringify('f'.repeat(32)));
    const runs = new RunsRepository(
      privateFiles,
      disk,
      new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32)]),
    );
    runs.start({ ...chatFor(project, 'first', 'polaris'), parent: 'person' }, 'person', false);
    runs.finish('first', 'succeeded');
    runs.start({ ...chatFor(project, 'second', 'polaris'), parent: 'person' }, 'person', false);
    runs.finish('second', 'succeeded');
    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    expect(report.value.map(({ taskId }) => taskId).toSorted()).toStrictEqual([
      'a'.repeat(32),
      'b'.repeat(32),
    ]);
  });

  test('[RUNS0-BUS-U05] a task ends with its PR: what comes after in its chats is a new task, with its own PR', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      privateFiles,
      disk,
      new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32)]),
    );
    const lead = { ...chatFor(project, 'lead', 'polaris'), parent: 'person' };
    runs.start(lead, 'person', false);
    runs.finish('lead', 'succeeded');
    runs.start(lead, 'lead');
    records.linkTask(project, {
      version: 1,
      taskId: 'a'.repeat(32),
      url: URL,
      openedByAgent: true,
    });
    runs.finish('lead', 'succeeded');
    runs.start(lead, 'lead');
    runs.finish('lead', 'succeeded');
    expect(runs.taskOf('lead')).toBe('c'.repeat(32));
    const second = 'https://github.com/ana/loja/pull/8';
    records.linkTask(project, {
      version: 1,
      taskId: 'a'.repeat(32),
      url: second,
      openedByAgent: true,
    });
    const report = records.runs(project);
    assert(report.ok);
    expect(
      report.value
        .map(({ executionId, taskId }) => [executionId, taskId])
        .toSorted(([a = ''], [b = '']) => a.localeCompare(b)),
    ).toStrictEqual([
      ['a'.repeat(32), 'a'.repeat(32)],
      ['b'.repeat(32), 'a'.repeat(32)],
      ['c'.repeat(32), 'c'.repeat(32)],
    ]);
    expect(records.taskPulls(project)).toStrictEqual({
      ok: true,
      value: [{ version: 1, taskId: 'a'.repeat(32), url: URL, openedByAgent: true }],
    });
  });

  test('[RUNS0-BUS-U06] the person iterating in a worktree is an iteration task, which goes on after its PR and starts over once concluded', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      new FsAdapter(folder()),
      disk,
      new ScriptedMock(AT, [ONE, A, TWO, B, THREE, C, FOUR, D]),
    );
    const person = { ...personFor(project), worktree: COPY };
    expect(runs.iterates(person)).toBe(true);
    runs.humanStart(person);
    runs.iterate(person);
    runs.turn('person', { input: { total: 10, cacheRead: 0, cacheWrite: null }, output: 1 });
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    runs.humanStart(person);
    runs.iterate(person);
    expect(runs.pull('person', URL, true)).toStrictEqual({ messages: 2, answers: 0 });
    records.linkTask(project, { version: 1, taskId: A, url: URL, openedByAgent: true });
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    runs.humanStart(person);
    runs.iterate(person);
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    expect(runs.conclude('person', true)).toStrictEqual({ ok: true, value: A });
    runs.humanStart(person);
    runs.iterate(person);
    const second = 'https://github.com/ana/loja/pull/8';
    expect(runs.pull('person', second, true)).toStrictEqual({ messages: 1, answers: 0 });
    runs.finish('person', 'succeeded');
    expect(shapeOf(records, project)).toStrictEqual([
      [A, A, 'iteration', ['codex']],
      [B, A, 'iteration', ['codex']],
      [C, A, 'iteration', ['codex']],
      [D, D, 'iteration', ['codex']],
    ]);
  });

  test('[RUNS0-BUS-U10] reopening a concluded iteration task lets the next iteration go on in it; a chat without a task has nothing to conclude', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(new FsAdapter(folder()), disk, new ScriptedMock(AT, [A, B]));
    const person = { ...personFor(project), worktree: COPY };
    expect(runs.conclude('person', true)).toStrictEqual({ ok: true, value: null });
    runs.iterate(person);
    runs.finish('person', 'succeeded');
    expect(runs.conclude('person', true)).toStrictEqual({ ok: true, value: A });
    expect(runs.conclude('person', false)).toStrictEqual({ ok: true, value: A });
    runs.iterate(person);
    runs.finish('person', 'succeeded');
    expect(shapeOf(records, project)).toStrictEqual([
      [A, A, 'iteration', ['codex']],
      [B, A, 'iteration', ['codex']],
    ]);
  });

  test('[RUNS0-BUS-U07] a delegation while iterating is a flow of the same task, without the messages of the iteration', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runs = new RunsRepository(
      new FsAdapter(folder()),
      disk,
      new ScriptedMock(AT, [ONE, A, TWO, B, C]),
    );
    const person = { ...personFor(project), worktree: COPY };
    runs.humanStart(person);
    runs.iterate(person);
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    runs.humanStart(person);
    runs.iterate(person);
    runs.start({ ...chatFor(project, 'lead', 'polaris'), parent: 'person' }, 'person', false);
    expect(runs.pull('lead', URL, true)).toStrictEqual({ messages: 1, answers: 0 });
    expect(runs.pull('person', URL, true)).toStrictEqual({ messages: 2, answers: 0 });
    runs.finish('lead', 'succeeded');
    runs.finish('person', 'succeeded');
    expect(shapeOf(records, project)).toStrictEqual([
      [A, A, 'iteration', ['codex']],
      [B, A, 'iteration', ['codex']],
      [C, A, 'flow', ['polaris']],
    ]);
  });

  test('[RUNS0-BUS-U08] a chat of the person iterates only in a worktree, its own or one it created, not by an old task', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    privateFiles.publish('metrics/flows/person.json', JSON.stringify('f'.repeat(32)));
    const runs = new RunsRepository(privateFiles, disk, new ScriptedMock(AT, ['a'.repeat(32)]));
    const person = personFor(project);
    expect(runs.iterates(person)).toBe(false);
    expect(runs.iterates({ ...chatFor(project, 'lead', 'polaris'), worktree: COPY })).toBe(false);
    runs.iterate(person);
    expect(runs.iterates(person)).toBe(true);
    expect(runs.taskOf('person')).toBe('a'.repeat(32));
  });

  test('[RUNS0-BUS-U09] a subagent working in a worktree is no iteration of its own', () => {
    const project = folder();
    const runs = new RunsRepository(
      new FsAdapter(folder()),
      new FsAdapter('/'),
      new ScriptedMock(AT, ['a'.repeat(32)]),
    );
    const helper = {
      ...personFor(project),
      id: 'ajudante',
      worktree: COPY,
      subagent: { caller: 'person', label: 'testes' },
    };
    expect(runs.iterates(helper)).toBe(false);
    expect(runs.iterates({ ...helper, subagent: undefined })).toBe(true);
  });

  test('[RUNS0-BUS-U11] a pending execution that does not read is put in quarantine, and the others still come back', () => {
    const project = folder();
    const secret = folder();
    const privateFiles = new FsAdapter(secret);
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    new RunsRepository(privateFiles, disk, new ScriptedMock(AT, [ID])).start(
      chatFor(project, 'parent', 'polaris'),
      'chat',
    );
    writeFileSync(join(secret, `metrics/pending/${ONE}.json`), '{"execution":');
    writeFileSync(join(secret, `metrics/pending/${TWO}.json`), '{"version":1}');
    const restored = new RunsRepository(privateFiles, disk, new ScriptedMock(AT, []));
    expect(restored.restore()).toStrictEqual({ ok: true, value: 1 });
    expect(restored.has('parent')).toBe(true);
    expect(readdirSync(join(secret, 'metrics/pending'))).toStrictEqual([`${ID}.json`]);
    expect(readdirSync(join(secret, 'quarantine/metrics/pending')).length).toBe(2);
  });
});
