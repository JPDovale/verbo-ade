import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

describe('AttributeService', () => {
  test('[ATTRIB-BUS-U01] each confirmed PR freezes the human interactions in its task', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    const person = 'person';
    const lead = 'lead';
    const child = 'child';
    const other = 'https://github.com/ana/loja/pull/8';
    const existing = 'https://github.com/ana/loja/pull/9';
    const recordedIds = ['b', 'c', 'a', 'd', 'e'].map((char) => char.repeat(32));
    const runsClock = new ScriptedMock(AT, recordedIds);
    const runs = new RunsRepository(privateFiles, disk, runsClock);
    const track = tracking(runs, runsClock);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    runs.humanStart(chatFor(project, person, 'human'));
    runs.humanAnswer(person);
    track.start.execute(chatFor(project, lead, 'polaris'), person);
    track.start.execute(chatFor(project, child, 'rigel'), lead);
    runs.humanAnswer(person);
    runs.humanAnswer(child);
    track.attribute.execute(child, URL, false);
    expect(track.attribute.execute(child, URL, true)).toStrictEqual({ messages: 1, answers: 3 });

    const resumedClock = new ScriptedMock(AT, ['f'.repeat(32)]);
    const resumed = new RunsRepository(privateFiles, disk, resumedClock);
    const resumedTrack = tracking(resumed, resumedClock);
    expect(resumed.restore()).toStrictEqual({ ok: true, value: 1 });
    resumed.interruptExcept([person, lead, child]);
    resumed.humanAnswer(child);
    expect(resumedTrack.attribute.execute(lead, URL, true)).toStrictEqual({
      messages: 1,
      answers: 3,
    });
    expect(resumedTrack.attribute.execute(child, other, true)).toStrictEqual({
      messages: 1,
      answers: 4,
    });
    expect(resumedTrack.attribute.execute(child, existing, false)).toBeUndefined();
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
});
