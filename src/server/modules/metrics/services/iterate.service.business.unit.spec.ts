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
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const C = 'c'.repeat(32);
const D = 'd'.repeat(32);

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

describe('IterateService', () => {
  test('[ITERAT-BUS-U01] the person iterating in a worktree is an iteration task, which goes on after its PR and starts over once concluded', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, [ONE, A, TWO, B, THREE, C, FOUR, D]);
    const runs = new RunsRepository(new FsAdapter(folder()), disk, runsClock);
    const track = tracking(runs, runsClock);
    const person = { ...personFor(project), worktree: COPY };
    expect(track.iterating.execute(person)).toBe(true);
    runs.humanStart(person);
    track.iterate.execute(person);
    runs.turn('person', { input: { total: 10, cacheRead: 0, cacheWrite: null }, output: 1 });
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    runs.humanStart(person);
    track.iterate.execute(person);
    expect(track.attribute.execute('person', URL, true)).toStrictEqual({ messages: 2, answers: 0 });
    records.linkTask(project, { version: 1, taskId: A, url: URL, openedByAgent: true });
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    runs.humanStart(person);
    track.iterate.execute(person);
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    expect(runs.conclude('person', true)).toStrictEqual({ ok: true, value: A });
    runs.humanStart(person);
    track.iterate.execute(person);
    const second = 'https://github.com/ana/loja/pull/8';
    expect(track.attribute.execute('person', second, true)).toStrictEqual({
      messages: 1,
      answers: 0,
    });
    runs.finish('person', 'succeeded');
    expect(shapeOf(records, project)).toStrictEqual([
      [A, A, 'iteration', ['codex']],
      [B, A, 'iteration', ['codex']],
      [C, A, 'iteration', ['codex']],
      [D, D, 'iteration', ['codex']],
    ]);
  });

  test('[ITERAT-BUS-U02] reopening a concluded iteration task lets the next iteration go on in it; a chat without a task has nothing to conclude', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, [A, B]);
    const runs = new RunsRepository(new FsAdapter(folder()), disk, runsClock);
    const track = tracking(runs, runsClock);
    const person = { ...personFor(project), worktree: COPY };
    expect(runs.conclude('person', true)).toStrictEqual({ ok: true, value: null });
    track.iterate.execute(person);
    runs.finish('person', 'succeeded');
    expect(runs.conclude('person', true)).toStrictEqual({ ok: true, value: A });
    expect(runs.conclude('person', false)).toStrictEqual({ ok: true, value: A });
    track.iterate.execute(person);
    runs.finish('person', 'succeeded');
    expect(shapeOf(records, project)).toStrictEqual([
      [A, A, 'iteration', ['codex']],
      [B, A, 'iteration', ['codex']],
    ]);
  });

  test('[ITERAT-BUS-U03] a delegation while iterating is a flow of the same task, without the messages of the iteration', () => {
    const project = folder();
    const disk = new FsAdapter('/');
    const records = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, [ONE, A, TWO, B, C]);
    const runs = new RunsRepository(new FsAdapter(folder()), disk, runsClock);
    const track = tracking(runs, runsClock);
    const person = { ...personFor(project), worktree: COPY };
    runs.humanStart(person);
    track.iterate.execute(person);
    runs.finish('person', 'succeeded');
    runs.humanEnd('person');
    runs.humanStart(person);
    track.iterate.execute(person);
    track.start.execute(
      { ...chatFor(project, 'lead', 'polaris'), parent: 'person' },
      'person',
      false,
    );
    expect(track.attribute.execute('lead', URL, true)).toStrictEqual({ messages: 1, answers: 0 });
    expect(track.attribute.execute('person', URL, true)).toStrictEqual({ messages: 2, answers: 0 });
    runs.finish('lead', 'succeeded');
    runs.finish('person', 'succeeded');
    expect(shapeOf(records, project)).toStrictEqual([
      [A, A, 'iteration', ['codex']],
      [B, A, 'iteration', ['codex']],
      [C, A, 'flow', ['polaris']],
    ]);
  });
});
