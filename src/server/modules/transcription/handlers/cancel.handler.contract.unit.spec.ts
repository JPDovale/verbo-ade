import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { HeardRepository } from '../repositories/heard.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { CancelService } from '../services/cancel.service';
import { CancelHandler } from './cancel.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A gravação `rec-t1`, começada às 12h e ainda gravando. */
const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 2,
  status: 'recording',
  text: '',
  error: null,
} as const;

describe('CancelHandler (contract)', () => {
  test('[CANC1-CTR-U01] the answer is the recording, as the contract says', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
    roots.push(dir);
    const recordings = new RecordingsRepository(new FsAdapter(dir));
    recordings.save({ version: 1, ...RECORDING });
    expect(
      await dispatch(new CancelHandler(new CancelService(recordings, new HeardRepository())), {
        id: 'rec-t1',
      }),
    ).toStrictEqual(ok({ ...RECORDING, status: 'interrupted' }));
  });
});
