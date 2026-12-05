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
import { BeginService } from '../services/begin.service';
import { StartService } from '../services/start.service';
import { IterateService } from '../services/iterate.service';
import { IteratingService } from '../services/iterating.service';
import { AttributeService } from '../services/attribute.service';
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

const ONE = '1'.repeat(32);
const TWO = '2'.repeat(32);

describe('RunsRepository', () => {
  test('[RUNS0-BUS-U01] checkpoints survive restart and publish the complete call tree once', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    const reader = new RecordsRepository(disk);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, [ID]);
    const runs = new RunsRepository(privateFiles, disk, runsClock);
    const track = tracking(runs, runsClock);
    track.start.execute(chatFor(project, 'private-parent', 'polaris'), 'private-chat');
    track.start.execute(chatFor(project, 'private-child', 'rigel'), 'private-parent');
    runs.turn('private-child', {
      input: { total: 90, cacheRead: 25, cacheWrite: null },
      output: 8,
    });
    track.attribute.execute('private-child', URL, true);
    track.attribute.execute('private-parent', URL, false);
    runs.finish('private-parent', 'succeeded');
    expect(reader.runs(project)).toStrictEqual({ ok: true, value: [] });

    const restoredClock = new ScriptedMock(AT, []);
    const restored = new RunsRepository(privateFiles, disk, restoredClock);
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

  test('[RUNS0-BUS-U11] a pending execution that does not read is put in quarantine, and the others still come back', () => {
    const project = folder();
    const secret = folder();
    const privateFiles = new FsAdapter(secret);
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, [ID]);
    const runs = new RunsRepository(privateFiles, disk, runsClock);
    const track = tracking(runs, runsClock);
    track.start.execute(chatFor(project, 'parent', 'polaris'), 'chat');
    writeFileSync(join(secret, `metrics/pending/${ONE}.json`), '{"execution":');
    writeFileSync(join(secret, `metrics/pending/${TWO}.json`), '{"version":1}');
    const restoredClock = new ScriptedMock(AT, []);
    const restored = new RunsRepository(privateFiles, disk, restoredClock);
    expect(restored.restore()).toStrictEqual({ ok: true, value: 1 });
    expect(restored.has('parent')).toBe(true);
    expect(readdirSync(join(secret, 'metrics/pending'))).toStrictEqual([`${ID}.json`]);
    expect(readdirSync(join(secret, 'quarantine/metrics/pending')).length).toBe(2);
  });
});
