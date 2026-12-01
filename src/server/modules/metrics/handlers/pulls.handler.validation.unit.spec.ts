import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { PullsRepository } from '../repositories/pulls.repository';
import { PullsService } from '../services/pulls.service';
import { PullsHandler } from './pulls.handler';

const handler = () =>
  new PullsHandler(
    new PullsService(
      new PullsRepository(new FsAdapter('/metrics-test-empty-private')),
      new RecordsRepository(new FsAdapter('/')),
    ),
  );

describe('PullsHandler', () => {
  test('[PULLS-VAL-U01] the IPC rejects an invalid request', async () => {
    const answer = await dispatch(handler(), { unexpected: true });
    expect(answer.ok).toBe(false);
    expect(!answer.ok && answer.error.code).toBe('invalid-input');
  });
});
