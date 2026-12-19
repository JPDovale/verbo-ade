import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { ModelService } from './model.service';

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

describe('ModelService', () => {
  test('[MODE2-BUS-U01] says the model is missing before it is downloaded', () => {
    const w = world();
    expect(new ModelService(w.model).execute()).toStrictEqual(
      ok({
        id: 'parakeet-tdt-0.6b-v3',
        name: 'Parakeet TDT 0.6B v3',
        status: 'missing',
        received: 0,
        total: 670576784,
        error: null,
      }),
    );
  });

  test('[MODE2-BUS-U02] says how the chosen model is', () => {
    const w = world();
    w.model.select('whisper-large-v3-turbo');
    expect(new ModelService(w.model).execute()).toStrictEqual(
      ok({
        id: 'whisper-large-v3-turbo',
        name: 'Whisper large-v3-turbo',
        status: 'missing',
        received: 0,
        total: 1036613791,
        error: null,
      }),
    );
  });
});
