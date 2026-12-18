import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const PARAKEET = 'parakeet-tdt-0.6b-v3';
const WHISPER = 'whisper-large-v3-turbo';

/** A pasta privada num diretório temporário, com as gravações e o modelo de fala nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  return {
    dir,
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

/** O Whisper inteiro na pasta. */
function whisper(w: ReturnType<typeof world>): void {
  ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'].forEach((name) =>
    w.documents.writeText(`models/whisper-large-v3-turbo-int8/${name}`, 'x'),
  );
}

describe('ModelRepository', () => {
  test('[MODE1-BUS-U01] lists only the files that are not in the folder yet, with where they come from', () => {
    const w = world();
    w.documents.writeText('models/parakeet-tdt-0.6b-v3-int8/tokens.txt', 'x');
    const missing = w.model.missing(PARAKEET);
    expect(missing.ok && missing.value.map((remote) => remote.url.split('/').at(-1))).toStrictEqual(
      ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx'],
    );
  });

  test('[MODE1-BUS-U02] counts what arrived of each file while downloading', () => {
    const w = world();
    expect(w.model.begin(PARAKEET)).toBe(true);
    expect(w.model.begin(PARAKEET)).toBe(false);
    w.model.advance(PARAKEET, '/x/encoder.int8.onnx', 1000);
    w.model.advance(PARAKEET, '/x/decoder.int8.onnx', 20);
    expect(w.model.state(PARAKEET)).toStrictEqual(
      ok({
        id: PARAKEET,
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
    const folder = join(w.dir, 'models/parakeet-tdt-0.6b-v3-int8');
    expect(w.model.files(PARAKEET)).toStrictEqual(
      ok({
        family: 'transducer',
        encoder: `${folder}/encoder.int8.onnx`,
        decoder: `${folder}/decoder.int8.onnx`,
        joiner: `${folder}/joiner.int8.onnx`,
        tokens: `${folder}/tokens.txt`,
      }),
    );
    expect(w.model.state(PARAKEET)).toStrictEqual(
      ok({
        id: PARAKEET,
        name: 'Parakeet TDT 0.6B v3',
        status: 'ready',
        received: 670576784,
        total: 670576784,
        error: null,
      }),
    );
  });

  test('[MODE1-BUS-U04] lists both models with their sizes, and whoever never chose uses the Parakeet already downloaded', () => {
    const w = ready();
    expect(w.model.models()).toStrictEqual(
      ok({
        selected: PARAKEET,
        models: [
          {
            id: PARAKEET,
            name: 'Parakeet TDT 0.6B v3',
            status: 'ready',
            received: 670576784,
            total: 670576784,
            error: null,
          },
          {
            id: WHISPER,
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

  test('[MODE1-BUS-U05] the Whisper comes from its fixed revision, checked file by file, and is heard as a Whisper', () => {
    const w = world();
    const folder = join(w.dir, 'models/whisper-large-v3-turbo-int8');
    const base =
      'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-turbo/resolve/2ca6ff69fc878651b770880507669577ac41c2ff';
    expect([w.model.missing(WHISPER), w.model.files(WHISPER)]).toStrictEqual([
      ok([
        {
          url: `${base}/turbo-encoder.int8.onnx`,
          target: `${folder}/turbo-encoder.int8.onnx`,
          sha256: 'b02dcdf54f348741e93fe732b67d933c8dcb6735655f710640143081db38878b',
        },
        {
          url: `${base}/turbo-decoder.int8.onnx`,
          target: `${folder}/turbo-decoder.int8.onnx`,
          sha256: '20accd02388482eb3a46bd615631adfdc85e1eb2c7db9ea3f02a40ffe6b81547',
        },
        {
          url: `${base}/turbo-tokens.txt`,
          target: `${folder}/turbo-tokens.txt`,
          sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
        },
      ]),
      ok({
        family: 'whisper',
        encoder: `${folder}/turbo-encoder.int8.onnx`,
        decoder: `${folder}/turbo-decoder.int8.onnx`,
        tokens: `${folder}/turbo-tokens.txt`,
      }),
    ]);
  });

  test('[MODE1-BUS-U06] two models download at the same time, each with its own progress, one download each', () => {
    const w = world();
    const started = [w.model.begin(PARAKEET), w.model.begin(WHISPER), w.model.begin(WHISPER)];
    w.model.advance(PARAKEET, '/x/encoder.int8.onnx', 10);
    w.model.advance(WHISPER, '/y/turbo-encoder.int8.onnx', 300);
    const models = w.model.models();
    expect([
      started,
      models.ok && models.value.models.map((model) => [model.status, model.received]),
    ]).toStrictEqual([
      [true, true, false],
      [
        ['downloading', 10],
        ['downloading', 300],
      ],
    ]);
  });

  test('[MODE1-BUS-U07] a download that fails beside another never shows on the other, which ends ready', () => {
    const w = world();
    w.model.begin(PARAKEET);
    w.model.begin(WHISPER);
    w.model.end(PARAKEET, 'a rede caiu');
    const during = w.model.state(WHISPER);
    whisper(w);
    w.model.end(WHISPER, null);
    expect([during, w.model.state(WHISPER), w.model.state(PARAKEET)]).toStrictEqual([
      ok({
        id: WHISPER,
        name: 'Whisper large-v3-turbo',
        status: 'downloading',
        received: 0,
        total: 1036613791,
        error: null,
      }),
      ok({
        id: WHISPER,
        name: 'Whisper large-v3-turbo',
        status: 'ready',
        received: 1036613791,
        total: 1036613791,
        error: null,
      }),
      ok({
        id: PARAKEET,
        name: 'Parakeet TDT 0.6B v3',
        status: 'failed',
        received: 0,
        total: 670576784,
        error: 'a rede caiu',
      }),
    ]);
  });

  test('[MODE1-BUS-U08] erasing removes the whole folder of the model, half downloads too, but not while it downloads', () => {
    const w = world();
    whisper(w);
    w.documents.writeText(
      'models/whisper-large-v3-turbo-int8/turbo-encoder.int8.onnx.1a2b.part',
      'x',
    );
    w.model.begin(WHISPER);
    const busy = w.model.erase(WHISPER);
    w.model.end(WHISPER, 'a rede caiu');
    expect([
      busy,
      w.model.erase(WHISPER),
      w.documents.list('models'),
      w.model.state(PARAKEET).ok,
    ]).toStrictEqual([
      fail({
        code: 'busy',
        message: 'Esse modelo está baixando: espere o download acabar para removê-lo.',
      }),
      ok({
        id: WHISPER,
        name: 'Whisper large-v3-turbo',
        status: 'missing',
        received: 0,
        total: 1036613791,
        error: null,
      }),
      ok([]),
      true,
    ]);
  });

  test('[MODE1-BUS-U09] the choice is written in the private folder and comes back after a restart', () => {
    const w = world();
    const before = w.model.selected();
    expect([
      before,
      w.model.select(WHISPER),
      w.documents.readData('transcription.yaml'),
      new ModelRepository(w.documents).selected(),
    ]).toStrictEqual([PARAKEET, ok(WHISPER), ok({ version: 1, model: WHISPER }), WHISPER]);
  });

  test('[MODE1-BUS-U10] a choice that does not read is the Parakeet, without an error', () => {
    const unknown = world();
    unknown.documents.writeData('transcription.yaml', { version: 1, model: 'whisper-large-v9' });
    const newer = world();
    newer.documents.writeData('transcription.yaml', { version: 2, language: 'en' });
    const unversioned = world();
    unversioned.documents.writeData('transcription.yaml', { model: WHISPER });
    const broken = world();
    broken.documents.writeText('transcription.yaml', 'model: [whisper');
    expect([
      unknown.model.selected(),
      newer.model.selected(),
      unversioned.model.selected(),
      broken.model.selected(),
    ]).toStrictEqual([PARAKEET, PARAKEET, PARAKEET, PARAKEET]);
  });

  test('[MODE1-BUS-U11] the model held for the recording on air stays when the choice changes', () => {
    const w = world();
    const before = w.model.held();
    w.model.hold(PARAKEET);
    w.model.select(WHISPER);
    expect([before, w.model.held(), w.model.selected()]).toStrictEqual([
      PARAKEET,
      PARAKEET,
      WHISPER,
    ]);
  });
});
