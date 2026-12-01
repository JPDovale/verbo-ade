import { describe, expect, test } from 'vitest';
import { metricsContract } from '../../../../shared/contracts/metrics.contract';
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
  test('[PULLS-CTR-U01] maps and validates the pulls operation', async () => {
    const subject = handler();
    expect(subject.contract).toBe(metricsContract.pulls);
    expect(await dispatch(subject, {})).toStrictEqual({ ok: true, value: { pulls: [] } });
  });

  test('[PULLS-CTR-U02] a PR from a server without evidences arrives with an empty list of them', () => {
    const pull = {
      chat: 'sala',
      project: '/loja',
      url: 'https://github.com/ana/loja/pull/7',
      openedByAgent: true,
      verdict: 'open',
    };
    expect(handler().contract.output.parse({ pulls: [pull] })).toStrictEqual({
      pulls: [{ ...pull, events: [] }],
    });
  });
});
