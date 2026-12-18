import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { PreloadService } from './preload.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com o modelo de fala nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  return { documents, model: new ModelRepository(documents), heard: new HeardRepository() };
}

/** O modelo de fala inteiro na pasta. */
function ready() {
  const w = world();
  ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'].forEach((name) =>
    w.documents.writeText(`models/parakeet-tdt-0.6b-v3-int8/${name}`, 'x'),
  );
  return w;
}

describe('PreloadService', () => {
  test('[PRELOA-BUS-U01] with the model ready, starts loading it at the rate of the recording', () => {
    const w = ready();
    const speech = new ScriptedSpeech();
    expect([
      new PreloadService(w.heard, w.model, speech).execute(),
      speech.loaded.map((loaded) => loaded.rate),
      ok(speech.loaded.at(0)?.files),
    ]).toStrictEqual([ok(true), [16_000], w.model.files('parakeet-tdt-0.6b-v3')]);
  });

  test('[PRELOA-BUS-U02] without the model, loads nothing', () => {
    const w = world();
    const speech = new ScriptedSpeech();
    expect([new PreloadService(w.heard, w.model, speech).execute(), speech.loaded]).toStrictEqual([
      ok(false),
      [],
    ]);
  });

  test('[PRELOA-BUS-U03] forgets what was heard of the previous recording', () => {
    const w = world();
    w.heard.join('rec-old', 0, Int16Array.of(1, 2));
    expect([
      new PreloadService(w.heard, w.model, new ScriptedSpeech()).execute(),
      w.heard.size(),
    ]).toStrictEqual([ok(false), 0]);
  });

  test('[PRELOA-BUS-U04] loads the chosen model and holds it for the recording that starts', () => {
    const w = ready();
    ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'].forEach((name) =>
      w.documents.writeText(`models/whisper-large-v3-turbo-int8/${name}`, 'x'),
    );
    w.model.select('whisper-large-v3-turbo');
    const speech = new ScriptedSpeech();
    const started = new PreloadService(w.heard, w.model, speech).execute();
    w.model.select('parakeet-tdt-0.6b-v3');
    expect([started, ok(speech.loaded.at(0)?.files), w.model.held()]).toStrictEqual([
      ok(true),
      w.model.files('whisper-large-v3-turbo'),
      'whisper-large-v3-turbo',
    ]);
  });

  test('[PRELOA-BUS-U05] with the chosen model not downloaded, loads nothing, not even another ready one', () => {
    const w = ready();
    w.model.select('whisper-large-v3-turbo');
    const speech = new ScriptedSpeech();
    expect([
      new PreloadService(w.heard, w.model, speech).execute(),
      speech.loaded,
      w.model.held(),
    ]).toStrictEqual([ok(false), [], 'whisper-large-v3-turbo']);
  });
});
