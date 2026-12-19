import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('DownloadHandler (business)', () => {
  test('[DOWNLO-BUS-U01] starts downloading a missing model and answers right away', async () => {
    const w = world();
    const handler = new DownloadHandler(new DownloadService(w.model, new ScriptedDownload()));
    expect(await handler.handle({})).toStrictEqual(
      ok({
        id: 'parakeet-tdt-0.6b-v3',
        name: 'Parakeet TDT 0.6B v3',
        status: 'downloading',
        received: 0,
        total: 670576784,
        error: null,
      }),
    );
  });
});
