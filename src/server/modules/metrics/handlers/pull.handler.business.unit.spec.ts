import { describe, expect, test } from 'vitest';
import { ScriptedMock as ClockMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { DetailsService } from '../services/details.service';
import { PullHandler } from './pull.handler';

describe('PullHandler', () => {
  test('[PULL2-BUS-U01] with no connected account, the card hears that GitHub is out of reach', async () => {
    const handler = new PullHandler(
      new DetailsService(
        new GithubMock(),
        new AccountsRepository(new FsAdapter('/metrics-test-empty-private'), new GithubMock()),
        new ClockMock('2026-12-01T12:00:00.000Z', []),
      ),
    );
    const answer = await handler.handle({ url: 'https://github.com/ana/loja/pull/7' });
    expect(!answer.ok && answer.error.code).toBe('github-unavailable');
  });
});
