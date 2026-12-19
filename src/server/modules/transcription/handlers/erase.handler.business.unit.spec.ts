import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { EraseService } from '../services/erase.service';
import { EraseHandler } from './erase.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com o Whisper inteiro nela. */
function ready() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'].forEach((name) =>
    documents.writeText(`models/whisper-large-v3-turbo-int8/${name}`, 'x'),
  );
  return { documents, model: new ModelRepository(documents) };
}

describe('EraseHandler (business)', () => {
  test('[ERASE-BUS-U01] removes the files of the model asked', async () => {
    const w = ready();
    const erased = await new EraseHandler(new EraseService(w.model)).handle({
      model: 'whisper-large-v3-turbo',
    });
    expect([erased.ok && erased.value.status, w.documents.list('models')]).toStrictEqual([
      'missing',
      { ok: true, value: [] },
    ]);
  });

  test('[ERASE-BUS-U02] refuses while the model downloads', async () => {
    const w = ready();
    w.model.begin('whisper-large-v3-turbo');
    expect(
      await new EraseHandler(new EraseService(w.model)).handle({ model: 'whisper-large-v3-turbo' }),
    ).toStrictEqual(
      fail({
        code: 'busy',
        message: 'Esse modelo está baixando: espere o download acabar para removê-lo.',
      }),
    );
  });
});
