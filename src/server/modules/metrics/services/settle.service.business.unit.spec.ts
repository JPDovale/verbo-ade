import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { PullsRepository } from '../repositories/pulls.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ReportService } from './report.service';
import { SettleService } from './settle.service';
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

const root = mkdtempSync(join(tmpdir(), 'verbo-settle-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));
const AT = '2026-11-29T00:00:00Z';
const URL = 'https://github.com/ana/loja/pull/345';

describe('SettleService', () => {
  test('[SETTLE-BUS-U01] a PR linked before it was recorded by task enters its task; a chat outside a flow stays out', () => {
    const project = join(root, 'project');
    const files = new FsAdapter(join(root, 'private'));
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const runsClock = new ScriptedMock(AT, ['d'.repeat(32)]);
    const runs = new RunsRepository(files, disk, runsClock);
    const track = tracking(runs, runsClock);
    track.start.execute(
      {
        id: 'lead',
        project,
        title: '',
        createdAt: AT,
        parent: 'person',
        subject: { kind: 'agent', slug: 'polaris' },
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
    runs.finish('lead', 'succeeded');
    const links = new PullsRepository(files);
    links.add({ chat: 'lead', project, url: URL, openedByAgent: true });
    links.add({
      chat: 'alone',
      project,
      url: 'https://github.com/ana/loja/pull/1',
      openedByAgent: true,
    });
    const records = new RecordsRepository(disk);
    const settle = new SettleService(links, runs, records);
    expect(settle.execute()).toStrictEqual({ ok: true, value: 1 });
    expect(settle.execute()).toStrictEqual({ ok: true, value: 1 });
    const report = new ReportService(records).execute(project);
    expect(report.ok && report.value.summary).toStrictEqual({ open: 1 });
    expect(report.ok && report.value.tasks.map((task) => task.pullRequests)).toStrictEqual([
      [{ url: URL, openedByAgent: true, verdict: 'open', events: [] }],
    ]);
  });
});
