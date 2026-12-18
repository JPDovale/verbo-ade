import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { EraseService } from './erase.service';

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
  return { documents, model: new ModelRepository(documents) };
}

describe('EraseService', () => {
  test('[ERAS0-BUS-U01] removes the chosen model, and the choice stays', () => {
    const w = ready();
    expect([
      new EraseService(w.model).execute('parakeet-tdt-0.6b-v3'),
      w.documents.list('models'),
      w.model.selected(),
    ]).toStrictEqual([
      ok({
        id: 'parakeet-tdt-0.6b-v3',
        name: 'Parakeet TDT 0.6B v3',
        status: 'missing',
        received: 0,
        total: 670576784,
        error: null,
      }),
      ok([]),
      'parakeet-tdt-0.6b-v3',
    ]);
  });

  test('[ERAS0-BUS-U02] refuses while the model downloads, and keeps its files', () => {
    const w = ready();
    w.model.begin('parakeet-tdt-0.6b-v3');
    expect([
      new EraseService(w.model).execute('parakeet-tdt-0.6b-v3'),
      w.documents.list('models/parakeet-tdt-0.6b-v3-int8'),
    ]).toStrictEqual([
      fail({
        code: 'busy',
        message: 'Esse modelo está baixando: espere o download acabar para removê-lo.',
      }),
      ok([
        { name: 'decoder.int8.onnx', kind: 'file' },
        { name: 'encoder.int8.onnx', kind: 'file' },
        { name: 'joiner.int8.onnx', kind: 'file' },
        { name: 'tokens.txt', kind: 'file' },
      ]),
    ]);
  });
});
