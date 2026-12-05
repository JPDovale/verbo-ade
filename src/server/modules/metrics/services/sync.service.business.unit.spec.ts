import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { SyncService } from './sync.service';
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

const project = mkdtempSync(join(tmpdir(), 'verbo-metrics-sync-'));
const AT = '2026-11-28T00:00:00.000Z';
const FIXED = '2026-11-29T00:00:00.000Z';
const REVERTED = '2026-12-01T00:00:00.000Z';
const NOW = '2026-12-05T01:00:00.000Z';
const URL = 'https://github.com/ana/loja/pull/7';
const FIX = 'https://github.com/ana/loja/pull/8';
const MERGE_SHA = 'a'.repeat(40);
const REVERT_SHA = 'b'.repeat(40);
afterEach(() => rmSync(project, { recursive: true, force: true }));

describe('SyncService', () => {
  test('[SYNC-BUS-U01] paginated GitHub evidence identifies a linked fix and a revert commit', async () => {
    const disk = new FsAdapter('/');
    const privateFiles = new FsAdapter(join(project, 'private'));
    const clock = new ScriptedMock(NOW, ['a'.repeat(32)]);
    const runs = new RunsRepository(privateFiles, disk, clock);
    const track = tracking(runs, clock);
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

    const accounts = new AccountsRepository(privateFiles, new GithubMock());
    accounts.put({ id: 'github', login: 'ana' });
    const original = {
      state: 'closed',
      merged_at: AT,
      merge_commit_sha: MERGE_SHA,
      title: 'Initial',
      body: null,
      base: { ref: 'main' },
    };
    const github = new GithubMock({
      reads: [
        original,
        [
          [],
          [{ event: 'cross-referenced', source: { issue: { html_url: FIX, pull_request: {} } } }],
        ],
        { ...original, merged_at: FIXED, title: 'Repair', body: `Fixes ${URL}` },
        [
          [],
          [
            {
              sha: REVERT_SHA,
              commit: {
                message: `This reverts commit ${MERGE_SHA}.`,
                committer: { date: REVERTED },
              },
            },
          ],
        ],
      ].map((value) => ok(JSON.stringify(value))),
    });
    const records = new RecordsRepository(disk);
    const sync = new SyncService(records, github, accounts, clock);
    expect(await sync.execute(project)).toStrictEqual({
      ok: true,
      value: { checked: 1, unavailable: [] },
    });
    const events = records.events(project, URL);
    expect(events.ok && events.value.map(({ kind, evidence }) => [kind, evidence])).toStrictEqual([
      ['merged', URL],
      ['fixed', FIX],
      ['reverted', `https://github.com/ana/loja/commit/${REVERT_SHA}`],
      ['observed', URL],
    ]);
    expect(await sync.execute(project)).toStrictEqual({
      ok: true,
      value: { checked: 0, unavailable: [] },
    });
  });
});
