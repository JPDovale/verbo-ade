import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { ReportService } from '../services/report.service';
import { ReportHandler } from './report.handler';

const handler = () =>
  new ReportHandler(new ReportService(new RecordsRepository(new FsAdapter('/'))));

describe('ReportHandler', () => {
  test('[REPO0-VAL-U01] the IPC rejects an invalid request', async () => {
    const answer = await dispatch(handler(), { project: 'relative/project' });
    expect(answer.ok).toBe(false);
    expect(!answer.ok && answer.error.code).toBe('invalid-input');
  });
});
