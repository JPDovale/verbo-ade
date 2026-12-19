import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { EraseService } from '../services/erase.service';
import { EraseHandler } from './erase.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** O handler, com a pasta privada num diretório temporário. */
function handler(): EraseHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new EraseHandler(new EraseService(new ModelRepository(new FsAdapter(dir))));
}

describe('EraseHandler (validation)', () => {
  test('[ERASE-VAL-U01] refuses a model the app does not know', async () => {
    const refused = await dispatch(handler(), { model: '../../config' });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });

  test('[ERASE-VAL-U02] refuses an input without the model', async () => {
    const refused = await dispatch(handler(), {});
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });
});
