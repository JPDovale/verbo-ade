import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { BeginService } from './begin.service';
import { StartService } from './start.service';
import { IterateService } from './iterate.service';
import { IteratingService } from './iterating.service';
import { AttributeService } from './attribute.service';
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

const AT = '2026-11-28T00:00:00.000Z';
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

describe('StartService', () => {
  test('[STAR1-BUS-U01] the whole agent flow of a conversation is one task, even delegated again after a pause', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const reader = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32)]);
    const runs = new RunsRepository(new FsAdapter(folder()), disk, runsClock);
    const track = tracking(runs, runsClock);
    const lead = { ...chatFor(project, 'lead', 'polaris'), parent: 'person' };
    const helper = { ...chatFor(project, 'helper', 'rigel'), parent: 'lead' };
    track.start.execute(lead, 'person');
    runs.finish('lead', 'succeeded');
    track.start.execute(helper, 'lead');
    runs.finish('helper', 'succeeded');
    const other = { ...chatFor(project, 'alone', 'sirius'), parent: 'someone-else' };
    track.start.execute(other, 'someone-else');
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

  test('[STAR1-BUS-U02] each delegation from the person is its own task, even if their chat was tied to an old one', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    privateFiles.publish('metrics/flows/person.json', JSON.stringify('f'.repeat(32)));
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32)]);
    const runs = new RunsRepository(privateFiles, disk, runsClock);
    const track = tracking(runs, runsClock);
    track.start.execute(
      { ...chatFor(project, 'first', 'polaris'), parent: 'person' },
      'person',
      false,
    );
    runs.finish('first', 'succeeded');
    track.start.execute(
      { ...chatFor(project, 'second', 'polaris'), parent: 'person' },
      'person',
      false,
    );
    runs.finish('second', 'succeeded');
    const report = new RecordsRepository(disk).runs(project);
    assert(report.ok);
    expect(report.value.map(({ taskId }) => taskId).toSorted()).toStrictEqual([
      'a'.repeat(32),
      'b'.repeat(32),
    ]);
  });

  test('[STAR1-BUS-U03] a task ends with its PR: what comes after in its chats is a new task, with its own PR', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32)]);
    const runs = new RunsRepository(privateFiles, disk, runsClock);
    const track = tracking(runs, runsClock);
    const lead = { ...chatFor(project, 'lead', 'polaris'), parent: 'person' };
    track.start.execute(lead, 'person', false);
    runs.finish('lead', 'succeeded');
    track.start.execute(lead, 'lead');
    records.linkTask(project, {
      version: 1,
      taskId: 'a'.repeat(32),
      url: URL,
      openedByAgent: true,
    });
    runs.finish('lead', 'succeeded');
    track.start.execute(lead, 'lead');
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
});
