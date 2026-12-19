import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { SelectService } from '../services/select.service';
import { SelectHandler } from './select.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** O handler, com a pasta privada num diretório temporário. */
function handler(): SelectHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new SelectHandler(new SelectService(new ModelRepository(new FsAdapter(dir))));
}

describe('SelectHandler (validation)', () => {
  test('[SELECT-VAL-U01] refuses a model the app does not know', async () => {
    const refused = await dispatch(handler(), { model: 'whisper-large-v9' });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });

  test('[SELECT-VAL-U02] refuses a field the contract does not take', async () => {
    const refused = await dispatch(handler(), { model: 'whisper-large-v3-turbo', extra: 1 });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });

  test('[SELECT-VAL-U03] refuses an input without the model', async () => {
    const refused = await dispatch(handler(), {});
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });
});
