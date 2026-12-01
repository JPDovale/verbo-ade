import { describe, expect, test } from 'vitest';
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
  test('[PULLS-BUS-U01] an empty store yields an empty view', async () => {
    expect(await handler().handle({})).toStrictEqual({ ok: true, value: { pulls: [] } });
  });
});
