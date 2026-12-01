import { describe, expect, test } from 'vitest';
import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { ReportService } from '../services/report.service';
import { ReportHandler } from './report.handler';

const handler = () =>
  new ReportHandler(new ReportService(new RecordsRepository(new FsAdapter('/'))));

describe('ReportHandler', () => {
  test('[REPO0-CTR-U01] maps and validates the report operation', async () => {
    const subject = handler();
    expect(subject.contract).toBe(metricsContract.report);
    expect(await dispatch(subject, { project: '/metrics-test-empty-project' })).toStrictEqual({
      ok: true,
      value: { summary: {}, tasks: [] },
    });
  });
});
