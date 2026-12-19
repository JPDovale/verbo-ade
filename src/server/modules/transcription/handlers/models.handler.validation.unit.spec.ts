import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { ModelsService } from '../services/models.service';
import { ModelsHandler } from './models.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** O handler, com a pasta privada num diretório temporário. */
function handler(): ModelsHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new ModelsHandler(new ModelsService(new ModelRepository(new FsAdapter(dir))));
}

describe('ModelsHandler (validation)', () => {
  test('[MODELS-VAL-U01] refuses an input the contract does not take', async () => {
    const refused = await dispatch(handler(), { model: 'whisper-large-v3-turbo' });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });
});
