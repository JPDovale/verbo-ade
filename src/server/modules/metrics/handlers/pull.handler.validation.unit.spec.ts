import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as ClockMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { DetailsService } from '../services/details.service';
import { PullHandler } from './pull.handler';

describe('PullHandler', () => {
  test('[PULL2-VAL-U01] the IPC rejects a link that is not a GitHub PR', async () => {
    const handler = new PullHandler(
      new DetailsService(
        new GithubMock(),
        new AccountsRepository(new FsAdapter('/metrics-test-empty-private'), new GithubMock()),
        new ClockMock('2026-12-01T12:00:00.000Z', []),
      ),
    );
    const answer = await dispatch(handler, { url: 'https://exemplo.com/pull/7' });
    expect(!answer.ok && answer.error.code).toBe('invalid-input');
  });
});
