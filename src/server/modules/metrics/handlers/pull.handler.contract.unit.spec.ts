import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock as ClockMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { DetailsService } from '../services/details.service';
import { PullHandler } from './pull.handler';

const root = mkdtempSync(join(tmpdir(), 'verbo-pull-handler-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('PullHandler', () => {
  test('[PULL2-CTR-U01] maps the pull operation and answers in its shape', async () => {
    const accounts = new AccountsRepository(new FsAdapter(join(root, 'private')), new GithubMock());
    accounts.put({ id: 'github', login: 'ana' });
    const pull = {
      title: 'Login',
      state: 'open',
      merged_at: null,
      created_at: '2026-11-29T12:00:00Z',
      user: null,
      head: { ref: 'verbo/login', sha: 'a'.repeat(40) },
      base: { ref: 'main' },
      additions: 1,
      deletions: 0,
      changed_files: 1,
      commits: 1,
      comments: 0,
      review_comments: 0,
    };
    const handler = new PullHandler(
      new DetailsService(
        new GithubMock({ reads: [ok(JSON.stringify(pull)), ok('{"check_runs":[]}'), ok('[]')] }),
        accounts,
        new ClockMock('2026-12-01T12:00:00.000Z', []),
      ),
    );
    expect(handler.contract).toBe(metricsContract.pull);
    const answer = await dispatch(handler, { url: 'https://github.com/ana/loja/pull/7' });
    expect(answer).toStrictEqual({
      ok: true,
      value: {
        title: 'Login',
        state: 'open',
        draft: false,
        author: null,
        head: 'verbo/login',
        base: 'main',
        additions: 1,
        deletions: 0,
        changedFiles: 1,
        commits: 1,
        comments: 0,
        createdAt: '2026-11-29T12:00:00Z',
        checks: { passed: 0, failed: 0, pending: 0, skipped: 0 },
        review: 'none',
      },
    });
  });
});
