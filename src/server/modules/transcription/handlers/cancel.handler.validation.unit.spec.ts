import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { HeardRepository } from '../repositories/heard.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { CancelService } from '../services/cancel.service';
import { CancelHandler } from './cancel.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** O handler sobre a pasta privada num diretório temporário. */
function handler(): CancelHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new CancelHandler(
    new CancelService(new RecordingsRepository(new FsAdapter(dir)), new HeardRepository()),
  );
}

describe('CancelHandler (validation)', () => {
  test('[CANC1-VAL-U01] refuses an id that is not one of a recording', async () => {
    const refused = await dispatch(handler(), { id: '../rec-t1' });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });

  test('[CANC1-VAL-U02] refuses a field the contract does not take', async () => {
    const refused = await dispatch(handler(), { id: 'rec-t1', keep: false });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });
});
