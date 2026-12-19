import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { InterruptService } from './interrupt.service';
import { PreloadService } from './preload.service';
import { StartService } from './start.service';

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

/** A gravação `rec-t1`, começada às 12h e ainda gravando. */
const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 0,
  status: 'recording',
  text: '',
  error: null,
} as const;

/** A gravação que começa, como a interface a vê. */
const STARTED = ok({
  id: 'rec-t1',
  startedAt: '2026-11-26T12:00:00.000Z',
  seconds: 0,
  status: 'recording',
  text: '',
  error: null,
});

/** O que começa gravações, com o que se ouve e o ouvido dados. */
function starter(w: ReturnType<typeof world>, heard: HeardRepository, speech: ScriptedSpeech) {
  return new StartService(
    w.recordings,
    new InterruptService(w.recordings),
    new FixedClock(),
    new PreloadService(heard, w.model, speech),
  );
}

describe('StartService', () => {
  test('[STAR3-BUS-U01] interrupts the recording that was still going and starts another', () => {
    const w = world();
    expect([
      w.recordings.save({ version: 1, ...RECORDING, id: 'rec-old' }).ok,
      new StartService(
        w.recordings,
        new InterruptService(w.recordings),
        new FixedClock(),
        new PreloadService(new HeardRepository(), w.model, new ScriptedSpeech()),
      ).execute(),
      w.recordings.read('rec-old'),
    ]).toStrictEqual([
      true,
      ok({
        id: 'rec-t1',
        startedAt: '2026-11-26T12:00:00.000Z',
        seconds: 0,
        status: 'recording',
        text: '',
        error: null,
      }),
      ok({ version: 1, ...RECORDING, id: 'rec-old', status: 'interrupted' }),
    ]);
  });

  test('[STAR3-BUS-U02] with the model ready, starts loading it without waiting', () => {
    const w = ready();
    const speech = new ScriptedSpeech();
    expect([
      starter(w, new HeardRepository(), speech).execute(),
      speech.loaded.map((loaded) => loaded.rate),
      ok(speech.loaded.at(0)?.files),
    ]).toStrictEqual([STARTED, [16_000], w.model.files('parakeet-tdt-0.6b-v3')]);
  });

  test('[STAR3-BUS-U03] without the model, loads nothing', () => {
    const w = world();
    const speech = new ScriptedSpeech();
    expect([starter(w, new HeardRepository(), speech).execute(), speech.loaded]).toStrictEqual([
      STARTED,
      [],
    ]);
  });

  test('[STAR3-BUS-U04] the recording starts even when the model fails to load', () => {
    const w = ready();
    const speech = new ScriptedSpeech(
      ok(''),
      fail({ code: 'speech-failed', message: 'O modelo de fala não conseguiu ouvir: sem memória' }),
    );
    expect([
      starter(w, new HeardRepository(), speech).execute(),
      speech.loaded.length,
    ]).toStrictEqual([STARTED, 1]);
  });

  test('[STAR3-BUS-U05] forgets what was heard of the previous recording', () => {
    const w = ready();
    const heard = new HeardRepository();
    heard.join('rec-old', 0, Int16Array.of(1, 2));
    expect([starter(w, heard, new ScriptedSpeech()).execute(), heard.size()]).toStrictEqual([
      STARTED,
      0,
    ]);
  });
});
