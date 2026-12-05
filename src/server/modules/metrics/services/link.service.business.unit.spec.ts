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
import { LinkService } from './link.service';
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

const root = mkdtempSync(join(tmpdir(), 'verbo-link-pull-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('LinkService', () => {
  test('[LINK0-BUS-U01] records a link for the chat and preserves it in the finished execution', () => {
    const project = join(root, 'project');
    const files = new FsAdapter(join(root, 'private'));
    const disk = new FsAdapter('/');
    const at = '2026-11-29T00:00:00Z';
    const runsClock = new ScriptedMock(at, ['b'.repeat(32), 'a'.repeat(32)]);
    const runs = new RunsRepository(files, disk, runsClock);
    const track = tracking(runs, runsClock);
    const links = new PullsRepository(files);
    const link = {
      chat: 'task',
      project,
      url: 'https://github.com/ana/loja/pull/7',
      openedByAgent: true,
    };
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    const task = {
      id: 'task',
      project,
      title: '',
      createdAt: at,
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
    runs.humanStart({ ...task, id: 'person' });
    track.start.execute(task, 'person');
    const humanInteractionsBeforeOpen = { messages: 1, answers: 0 };
    const records = new RecordsRepository(disk);
    expect(new LinkService(links, runs, records, track.attribute).execute(link)).toStrictEqual({
      ok: true,
      value: { ...link, humanInteractionsBeforeOpen },
    });
    expect(links.list()).toStrictEqual({
      ok: true,
      value: [{ ...link, humanInteractionsBeforeOpen }],
    });
    expect(records.taskPulls(project)).toStrictEqual({
      ok: true,
      value: [
        {
          version: 1,
          taskId: 'a'.repeat(32),
          url: link.url,
          openedByAgent: true,
          humanInteractionsBeforeOpen,
        },
      ],
    });
    runs.finish('task', 'succeeded');
    const archived = new RecordsRepository(disk).runs(project);
    expect(archived.ok && archived.value[0]?.pullRequests).toStrictEqual([
      { url: link.url, callId: 1, openedByAgent: true, humanInteractionsBeforeOpen },
    ]);
  });

  test('[LINK0-BUS-U02] a PR opened in a turn that is not an execution still counts for the task', () => {
    const project = join(root, 'project');
    const files = new FsAdapter(join(root, 'private'));
    const disk = new FsAdapter('/');
    const runsClock = new ScriptedMock('2026-11-29T00:00:00Z', ['c'.repeat(32)]);
    const runs = new RunsRepository(files, disk, runsClock);
    const track = tracking(runs, runsClock);
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    track.start.execute(
      {
        id: 'lead',
        project,
        title: '',
        createdAt: '2026-11-29T00:00:00Z',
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
    const records = new RecordsRepository(disk);
    const link = {
      chat: 'lead',
      project,
      url: 'https://github.com/ana/loja/pull/9',
      openedByAgent: true,
    };
    new LinkService(new PullsRepository(files), runs, records, track.attribute).execute(link);
    expect(records.taskPulls(project)).toStrictEqual({
      ok: true,
      value: [{ version: 1, taskId: 'c'.repeat(32), url: link.url, openedByAgent: true }],
    });
    const archived = records.runs(project);
    expect(archived.ok && archived.value.map((run) => run.pullRequests)).toStrictEqual([[]]);
  });
});
