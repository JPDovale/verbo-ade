import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';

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

describe('ModelRepository', () => {
  test('[MODE1-BUS-U01] lists only the files that are not in the folder yet, with where they come from', () => {
    const w = world();
    w.documents.writeText('models/parakeet-tdt-0.6b-v3-int8/tokens.txt', 'x');
    const missing = w.model.missing();
    expect(missing.ok && missing.value.map((remote) => remote.url.split('/').at(-1))).toStrictEqual(
      ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx'],
    );
  });

  test('[MODE1-BUS-U02] counts what arrived of each file while downloading', () => {
    const w = world();
    expect(w.model.begin()).toBe(true);
    expect(w.model.begin()).toBe(false);
    w.model.advance('/x/encoder.int8.onnx', 1000);
    w.model.advance('/x/decoder.int8.onnx', 20);
    expect(w.model.state()).toStrictEqual(
      ok({
        name: 'Parakeet TDT 0.6B v3',
        status: 'downloading',
        received: 1020,
        total: 670576784,
        error: null,
      }),
    );
  });

  test('[MODE1-BUS-U03] the files of a ready model are the ones in the folder', () => {
    const w = ready();
    const files = w.model.files();
    expect(
      files.ok && Object.values(files.value).map((path) => path.split('/').at(-1)),
    ).toStrictEqual(['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt']);
    expect(w.model.state()).toStrictEqual(
      ok({
        name: 'Parakeet TDT 0.6B v3',
        status: 'ready',
        received: 670576784,
        total: 670576784,
        error: null,
      }),
    );
  });
});
