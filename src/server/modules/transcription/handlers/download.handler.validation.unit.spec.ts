import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedDownload } from '../../../shared/providers/download/mocks/scripted.mock';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { DownloadService } from '../services/download.service';
import { DownloadHandler } from './download.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com as gravações e o modelo de fala nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  return {
    documents,
    recordings: new RecordingsRepository(documents),
    model: new ModelRepository(documents),
  };
}

describe('DownloadHandler (validation)', () => {
  test('[DOWNLO-VAL-U01] refuses an input the contract does not take', async () => {
    const w = world();
    const refused = await dispatch(
      new DownloadHandler(new DownloadService(w.model, new ScriptedDownload())),
      { extra: 1 },
    );
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });

  test('[DOWNLO-VAL-U02] refuses a model the app does not know', async () => {
    const w = world();
    const refused = await dispatch(
      new DownloadHandler(new DownloadService(w.model, new ScriptedDownload())),
      { model: 'whisper-large-v9' },
    );
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });

  test('[DOWNLO-VAL-U03] takes an input without the model, and the one of a known model', async () => {
    const w = world();
    const handler = new DownloadHandler(new DownloadService(w.model, new ScriptedDownload()));
    const chosen = await dispatch(handler, {});
    const whisper = await dispatch(handler, { model: 'whisper-large-v3-turbo' });
    expect([chosen, whisper]).toStrictEqual([
      ok({
        id: 'parakeet-tdt-0.6b-v3',
        name: 'Parakeet TDT 0.6B v3',
        status: 'downloading',
        received: 0,
        total: 670576784,
        error: null,
      }),
      ok({
        id: 'whisper-large-v3-turbo',
        name: 'Whisper large-v3-turbo',
        status: 'downloading',
        received: 0,
        total: 1036613791,
        error: null,
      }),
    ]);
  });
});
