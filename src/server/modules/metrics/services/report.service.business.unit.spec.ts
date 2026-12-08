import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ReportService } from './report.service';
import { BeginService } from './begin.service';
import { StartService } from './start.service';
import { IterateService } from './iterate.service';
import { IteratingService } from './iterating.service';
import { AttributeService } from './attribute.service';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';

/** O começo, a iteração e o vínculo das execuções das métricas, sobre o mesmo registro e relógio. */
function tracking(runs: RunsRepository, clock: ClockProvider) {
  const begin = new BeginService(runs);
  return {
    start: new StartService(begin, runs, clock),
    iterate: new IterateService(begin, runs, clock),
    iterating: new IteratingService(runs),
    attribute: new AttributeService(runs),
  };
}

const project = mkdtempSync(join(tmpdir(), 'verbo-metrics-report-'));
const AT = '2026-11-28T00:00:00.000Z';
const URL = 'https://github.com/ana/loja/pull/7';
const FIX = 'https://github.com/ana/loja/pull/8';
afterEach(() => rmSync(project, { recursive: true, force: true }));

describe('ReportService', () => {
  test('[REPORT-BUS-U01] merge is in observation until a full check and later fix supersedes acceptance', () => {
    const disk = new FsAdapter('/');
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32)]);
    const runs = new RunsRepository(new FsAdapter(join(project, 'private')), disk, runsClock);
    const track = tracking(runs, runsClock);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    track.start.execute(
      {
        id: 'child',
        title: '',
        project,
        createdAt: AT,
        parent: 'person',
        subject: { kind: 'agent', slug: 'dev' },
        runtime: {
          provider: 'codex',
          model: 'gpt-6.2-sol',
          reasoningEffort: 'high',
          approvalPolicy: 'never',
          sandbox: 'workspace-write',
        },
      },
      'person',
    );
    track.attribute.execute('child', URL, true);
    runs.finish('child', 'succeeded');

    const records = new RecordsRepository(disk);
    const report = new ReportService(records);
    const event = { version: 1, pullRequest: URL, evidence: URL } as const;
    records.append(project, { ...event, kind: 'merged', at: AT });
    const merged = report.execute(project);
    expect(merged.ok && merged.value.summary).toStrictEqual({ observing: 1 });
    records.append(project, { ...event, kind: 'observed', at: '2026-12-05T00:00:00.000Z' });
    const accepted = report.execute(project);
    expect(accepted.ok && accepted.value.summary).toStrictEqual({ accepted: 1 });
    records.append(project, {
      ...event,
      kind: 'fixed',
      at: '2026-12-07T00:00:00.000Z',
      evidence: FIX,
    });
    const fixed = report.execute(project);
    expect(fixed.ok && fixed.value.summary).toStrictEqual({ fixed: 1 });
  });

  test('[REPORT-BUS-U02] the executions of one conversation are one task: its duration is the work of all of them', () => {
    const disk = new FsAdapter('/');
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32)]);
    const runs = new RunsRepository(new FsAdapter(join(project, 'private')), disk, runsClock);
    const track = tracking(runs, runsClock);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const chat = {
      id: 'child',
      title: '',
      project,
      createdAt: AT,
      parent: 'person',
      subject: { kind: 'agent', slug: 'dev' },
      runtime: {
        provider: 'codex',
        model: 'gpt-6.2-sol',
        reasoningEffort: 'high',
        approvalPolicy: 'never',
        sandbox: 'workspace-write',
      },
    } as const;
    track.start.execute(chat, 'person');
    track.attribute.execute('child', URL, true);
    runs.finish('child', 'succeeded');
    track.start.execute(chat, 'person');
    runs.finish('child', 'succeeded');
    const report = new ReportService(new RecordsRepository(disk)).execute(project);
    expect(report.ok && report.value.summary).toStrictEqual({ open: 1 });
    expect(report.ok && report.value.tasks.length).toBe(1);
    const [task] = (report.ok && report.value.tasks) || [];
    expect(task?.taskId).toBe('a'.repeat(32));
    expect(task?.executions.map((run) => run.executionId)).toStrictEqual([
      'a'.repeat(32),
      'b'.repeat(32),
    ]);
    expect(task?.elapsedMs).toBe(0);
    expect(task?.pullRequests.map((pull) => pull.url)).toStrictEqual([URL]);
  });

  test('[REPORT-BUS-U03] executions with the same task are counted once, whatever chat they came from', () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const base = {
      version: 1,
      startedAt: AT,
      finishedAt: AT,
      elapsedMs: 1000,
      calls: [
        {
          id: 1,
          parentId: null,
          agent: 'dev',
          provider: 'codex',
          model: null,
          effort: null,
          startedAt: AT,
          finishedAt: AT,
          durationMs: 1000,
          status: 'succeeded',
          turns: 1,
          measuredTurns: 0,
          tokens: null,
          evals: [],
        },
      ],
      pullRequests: [],
    };
    const folder = `${verboFolderOf(project)}/metrics/runs/2026/11/28`;
    const write = (id: string, task: string): void =>
      void disk.publish(
        `${folder}/${id}.json`,
        JSON.stringify({ ...base, executionId: id, taskId: task }),
        true,
      );
    write('a'.repeat(32), 'a'.repeat(32));
    write('b'.repeat(32), 'a'.repeat(32));
    write('c'.repeat(32), 'c'.repeat(32));
    const report = new ReportService(new RecordsRepository(disk)).execute(project);
    expect(report.ok && report.value.summary).toStrictEqual({ 'no-pr': 2 });
    expect(
      report.ok &&
        report.value.tasks.map((task) => [task.taskId, task.executions.length, task.elapsedMs]),
    ).toStrictEqual([
      ['a'.repeat(32), 2, 1000],
      ['c'.repeat(32), 1, 1000],
    ]);
  });

  test('[REPORT-BUS-U04] overlapping executions of a task count their shared time once', () => {
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const call = {
      id: 1,
      parentId: null,
      agent: 'dev',
      provider: 'codex',
      model: null,
      effort: null,
      startedAt: AT,
      finishedAt: AT,
      durationMs: 1000,
      status: 'succeeded',
      turns: 1,
      measuredTurns: 0,
      tokens: null,
      evals: [],
    };
    const folder = `${verboFolderOf(project)}/metrics/runs/2026/11/28`;
    const task = 'e'.repeat(32);
    const runs = [
      ['e'.repeat(32), '2026-11-28T00:00:00.000Z', 60_000],
      ['f'.repeat(32), '2026-11-28T00:00:30.000Z', 60_000],
      ['1'.repeat(32), '2026-11-28T00:05:00.000Z', 10_000],
    ] as const;
    runs.forEach(([id, startedAt, elapsedMs]) =>
      disk.publish(
        `${folder}/${id}.json`,
        JSON.stringify({
          version: 1,
          executionId: id,
          taskId: task,
          startedAt,
          finishedAt: startedAt,
          elapsedMs,
          calls: [call],
          pullRequests: [],
        }),
        true,
      ),
    );
    const report = new ReportService(new RecordsRepository(disk)).execute(project);
    expect(report.ok && report.value.tasks.map((one) => one.elapsedMs)).toStrictEqual([100_000]);
  });

  test('[REPORT-BUS-U05] a task that only iterated is an iteration task; one delegation makes it a flow', () => {
    const disk = new FsAdapter('/');
    const own = mkdtempSync(join(tmpdir(), 'verbo-metrics-modes-'));
    new ManifestsRepository(disk).write(own, { name: 'Loja', version: 1 });
    const call = {
      id: 1,
      parentId: null,
      agent: 'claude-code',
      provider: 'claude-code',
      model: null,
      effort: null,
      startedAt: AT,
      finishedAt: AT,
      durationMs: 1000,
      status: 'succeeded',
      turns: 1,
      measuredTurns: 0,
      tokens: null,
      evals: [],
    };
    const base = { version: 1, startedAt: AT, finishedAt: AT, elapsedMs: 1000, pullRequests: [] };
    const folder = `${verboFolderOf(own)}/metrics/runs/2026/11/28`;
    const write = (id: string, task: string, mode: 'flow' | 'iteration'): void =>
      void disk.publish(
        `${folder}/${id}.json`,
        JSON.stringify({ ...base, calls: [call], executionId: id, taskId: task, mode }),
        true,
      );
    write('a'.repeat(32), 'a'.repeat(32), 'iteration');
    write('b'.repeat(32), 'a'.repeat(32), 'iteration');
    write('c'.repeat(32), 'c'.repeat(32), 'iteration');
    write('d'.repeat(32), 'c'.repeat(32), 'flow');
    const report = new ReportService(new RecordsRepository(disk)).execute(own);
    rmSync(own, { recursive: true, force: true });
    expect(
      report.ok &&
        report.value.tasks
          .map((task) => [task.taskId, task.mode])
          .toSorted(([a = ''], [b = '']) => a.localeCompare(b)),
    ).toStrictEqual([
      ['a'.repeat(32), 'iteration'],
      ['c'.repeat(32), 'flow'],
    ]);
  });

  test('[REPORT-BUS-U06] a review is a review task with the verdict of the reviewed PR, out of the verdict count', () => {
    const disk = new FsAdapter('/');
    const own = mkdtempSync(join(tmpdir(), 'verbo-metrics-review-'));
    new ManifestsRepository(disk).write(own, { name: 'Loja', version: 1 });
    const records = new RecordsRepository(disk);
    const call = {
      id: 1,
      parentId: null,
      agent: 'regulus',
      provider: 'claude-code',
      model: null,
      effort: null,
      startedAt: AT,
      finishedAt: AT,
      durationMs: 1000,
      status: 'succeeded',
      turns: 1,
      measuredTurns: 0,
      tokens: null,
      evals: [],
    };
    const base = { version: 1, startedAt: AT, finishedAt: AT, elapsedMs: 1000, calls: [call] };
    const folder = `${verboFolderOf(own)}/metrics/runs/2026/11/28`;
    const reviewed = { url: URL, callId: 1, openedByAgent: false };
    for (const [id, mode, pullRequests] of [
      ['a'.repeat(32), 'review', [reviewed]],
      ['b'.repeat(32), 'review', [reviewed]],
      ['c'.repeat(32), 'flow', []],
    ] as const)
      disk.publish(
        `${folder}/${id}.json`,
        JSON.stringify({
          ...base,
          executionId: id,
          taskId: id.slice(0, 1).repeat(32),
          mode,
          pullRequests,
        }),
        true,
      );
    records.append(own, { version: 1, pullRequest: URL, kind: 'merged', at: AT, evidence: URL });
    const report = new ReportService(records).execute(own);
    rmSync(own, { recursive: true, force: true });
    expect(
      report.ok &&
        report.value.tasks
          .map((task) => [task.taskId.slice(0, 1), task.mode, task.verdict])
          .toSorted(([a = ''], [b = '']) => a.localeCompare(b)),
    ).toStrictEqual([
      ['a', 'review', 'observing'],
      ['b', 'review', 'observing'],
      ['c', 'flow', 'no-pr'],
    ]);
    expect(report.ok && report.value.summary).toStrictEqual({ 'no-pr': 1 });
  });
});
