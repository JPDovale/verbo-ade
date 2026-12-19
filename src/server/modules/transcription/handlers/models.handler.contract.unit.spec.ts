import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { ModelsService } from '../services/models.service';
import { ModelsHandler } from './models.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com o Parakeet inteiro nela. */
function ready() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'].forEach((name) =>
    documents.writeText(`models/parakeet-tdt-0.6b-v3-int8/${name}`, 'x'),
  );
  return { model: new ModelRepository(documents) };
}

describe('ModelsHandler (contract)', () => {
  test('[MODELS-CTR-U01] the answer is the one the contract says', async () => {
    const w = ready();
    expect(await dispatch(new ModelsHandler(new ModelsService(w.model)), {})).toStrictEqual(
      ok({
        selected: 'parakeet-tdt-0.6b-v3',
        models: [
          {
            id: 'parakeet-tdt-0.6b-v3',
            name: 'Parakeet TDT 0.6B v3',
            status: 'ready',
            received: 670576784,
            total: 670576784,
            error: null,
          },
          {
            id: 'whisper-large-v3-turbo',
            name: 'Whisper large-v3-turbo',
            status: 'missing',
            received: 0,
            total: 1036613791,
            error: null,
          },
        ],
      }),
    );
  });
});
