import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedDownload } from '../../../shared/providers/download/mocks/scripted.mock';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { DownloadService } from './download.service';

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

/** O modelo de fala inteiro na pasta. */
function ready() {
  const w = world();
  ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'].forEach((name) =>
    w.documents.writeText(`models/parakeet-tdt-0.6b-v3-int8/${name}`, 'x'),
  );
  return w;
}

describe('DownloadService', () => {
  test('[DOWN0-BUS-U01] downloads each missing file of the model, one after the other', async () => {
    const w = world();
    const download = new ScriptedDownload();
    expect(new DownloadService(w.model, download).execute()).toStrictEqual(
      ok({
        name: 'Parakeet TDT 0.6B v3',
        status: 'downloading',
        received: 0,
        total: 670576784,
        error: null,
      }),
    );
    await vi.waitFor(() =>
      expect(w.model.state()).toStrictEqual(
        ok({
          name: 'Parakeet TDT 0.6B v3',
          status: 'missing',
          received: 0,
          total: 670576784,
          error: null,
        }),
      ),
    );
    expect(download.fetched.map((remote) => remote.target.split('/').at(-1))).toStrictEqual([
      'encoder.int8.onnx',
      'decoder.int8.onnx',
      'joiner.int8.onnx',
      'tokens.txt',
    ]);
  });

  test('[DOWN0-BUS-U02] a file that fails stops the download and says why', async () => {
    const w = world();
    const cut = { code: 'download-failed', message: 'a rede caiu' };
    const download = new ScriptedDownload({}, { 'decoder.int8.onnx': cut });
    new DownloadService(w.model, download).execute();
    await vi.waitFor(() =>
      expect(w.model.state()).toStrictEqual(
        ok({
          name: 'Parakeet TDT 0.6B v3',
          status: 'failed',
          received: 0,
          total: 670576784,
          error: 'a rede caiu',
        }),
      ),
    );
    expect(download.fetched.length).toBe(2);
  });

  test('[DOWN0-BUS-U03] a model already in the folder is not downloaded again', () => {
    const w = ready();
    const download = new ScriptedDownload();
    expect([new DownloadService(w.model, download).execute(), download.fetched]).toStrictEqual([
      ok({
        name: 'Parakeet TDT 0.6B v3',
        status: 'ready',
        received: 670576784,
        total: 670576784,
        error: null,
      }),
      [],
    ]);
  });
});
