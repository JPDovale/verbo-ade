import { describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { ReportService } from '../services/report.service';
import { ReportHandler } from './report.handler';

const handler = () =>
  new ReportHandler(new ReportService(new RecordsRepository(new FsAdapter('/'))));

describe('ReportHandler', () => {
  test('[REPO0-BUS-U01] an empty store yields an empty view', async () => {
    expect(await handler().handle({ project: '/metrics-test-empty-project' })).toStrictEqual({
      ok: true,
      value: { summary: {}, tasks: [] },
    });
  });
});
