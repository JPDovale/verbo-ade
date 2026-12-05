import { describe, expect, test } from 'vitest';
import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { ReportService } from '../services/report.service';
import { SummaryService } from '../services/summary.service';
import { SummaryHandler } from './summary.handler';

const handler = () =>
  new SummaryHandler(
    new SummaryService(
      new ReportService(new RecordsRepository(new FsAdapter('/'))),
      new FixedMock('2026-11-26T12:00:00.000Z'),
    ),
  );

describe('SummaryHandler', () => {
  test('[SUMMAR-CTR-U01] maps and validates the summary operation', async () => {
    const subject = handler();
    expect(subject.contract).toBe(metricsContract.summary);
    const answer = await dispatch(subject, {
      project: '/metrics-test-empty-project',
      timeZone: 'America/Sao_Paulo',
      limit: 5,
    });
    expect(
      answer.ok && metricsContract.summary.output.safeParse(answer.value).data?.history,
    ).toStrictEqual({ total: 0, longest: 1, tasks: [] });
  });
});
