import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { AppendService } from './append.service';
import { ListenService } from './listen.service';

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

/** Duas amostras em silêncio (4 bytes de PCM), em base64. */
const SILENCE = 'AAAAAA==';

/** Com a gravação `rec-t1` guardada, já com um pedaço de áudio. */
function recorded<W extends ReturnType<typeof world>>(w: W): W {
  w.recordings.save({ version: 1, ...RECORDING });
  w.recordings.addChunk('rec-t1', 0, SILENCE);
  return w;
}

describe('AppendService', () => {
  test('[APPE0-BUS-U01] adds the seconds of the piece to the recording', () => {
    const w = recorded(world());
    expect(
      new AppendService(
        w.recordings,
        new ListenService(w.recordings, w.model, new HeardRepository(), new ScriptedSpeech()),
      ).execute('rec-t1', 1, 'AAAAAAAAAAA='),
    ).toStrictEqual(ok({ ...RECORDING, seconds: 0.00025 }));
  });

  test('[APPE0-BUS-U02] refuses audio for a recording that was already transcribed', () => {
    const w = recorded(world());
    expect([
      w.recordings.save({ version: 1, ...RECORDING, status: 'transcribed' }).ok,
      new AppendService(
        w.recordings,
        new ListenService(w.recordings, w.model, new HeardRepository(), new ScriptedSpeech()),
      ).execute('rec-t1', 1, SILENCE),
    ]).toStrictEqual([
      true,
      fail({ code: 'not-recording', message: 'Essa gravação já parou de receber áudio.' }),
    ]);
  });

  test('[APPE0-BUS-U03] the stored piece goes to who listens to the recording on air', () => {
    const w = recorded(ready());
    const heard = new HeardRepository();
    const speech = new ScriptedSpeech();
    const append = new AppendService(
      w.recordings,
      new ListenService(w.recordings, w.model, heard, speech),
    );
    expect([
      append.execute('rec-t1', 1, 'AAAAAAAAAAA='),
      speech.loaded.length,
      heard.take('rec-t1')?.sequences,
    ]).toStrictEqual([ok({ ...RECORDING, seconds: 0.00025 }), 1, [1]]);
  });

  test('[APPE0-BUS-U04] a piece that could not be stored does not go to who listens', () => {
    const w = ready();
    w.recordings.save({ version: 1, ...RECORDING });
    w.documents.writeText('recordings/rec-t1/chunks', 'não é uma pasta');
    const heard = new HeardRepository();
    const speech = new ScriptedSpeech();
    const append = new AppendService(
      w.recordings,
      new ListenService(w.recordings, w.model, heard, speech),
    );
    expect([
      append.execute('rec-t1', 0, SILENCE).ok,
      speech.loaded.length,
      heard.size(),
      w.recordings.read('rec-t1'),
    ]).toStrictEqual([false, 0, 0, ok({ version: 1, ...RECORDING })]);
  });
});
