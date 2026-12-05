import { describe, expect, test } from 'vitest';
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
  test('[SUMMAR-VAL-U01] the IPC rejects a relative project, a missing zone and a page of zero', async () => {
    const answers = await Promise.all([
      dispatch(handler(), { project: 'relative/project', timeZone: 'UTC' }),
      dispatch(handler(), { project: '/metrics-test-empty-project', timeZone: '' }),
      dispatch(handler(), { project: '/metrics-test-empty-project', timeZone: 'UTC', limit: 0 }),
    ]);
    expect(answers.map((answer) => !answer.ok && answer.error.code)).toStrictEqual([
      'invalid-input',
      'invalid-input',
      'invalid-input',
    ]);
  });
});
