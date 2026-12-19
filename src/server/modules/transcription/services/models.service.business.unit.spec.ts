import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { ModelsService } from './models.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com os modelos de fala nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  return { documents, model: new ModelRepository(documents) };
}

describe('ModelsService', () => {
  test('[MODE3-BUS-U01] lists each model with its state, in order, and the chosen one', () => {
    const w = world();
    ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'].forEach((name) =>
      w.documents.writeText(`models/whisper-large-v3-turbo-int8/${name}`, 'x'),
    );
    w.model.select('whisper-large-v3-turbo');
    expect(new ModelsService(w.model).execute()).toStrictEqual(
      ok({
        selected: 'whisper-large-v3-turbo',
        models: [
          {
            id: 'parakeet-tdt-0.6b-v3',
            name: 'Parakeet TDT 0.6B v3',
            status: 'missing',
            received: 0,
            total: 670576784,
            error: null,
          },
          {
            id: 'whisper-large-v3-turbo',
            name: 'Whisper large-v3-turbo',
            status: 'ready',
            received: 1036613791,
            total: 1036613791,
            error: null,
          },
        ],
      }),
    );
  });
});
