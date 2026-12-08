import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { TranscribeService } from './transcribe.service';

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

describe('TranscribeService', () => {
  test('[TRAN0-BUS-U01] transcribes all the audio of the recording and keeps the text', async () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá, mundo'));
    const transcribed = await new TranscribeService(w.recordings, w.model, speech).execute(
      'rec-t1',
    );
    expect([transcribed, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      ok({ ...RECORDING, status: 'transcribed', text: 'olá, mundo' }),
      [[2]],
    ]);
  });

  test('[TRAN0-BUS-U02] without the model, the recording stays saved as failed', async () => {
    const w = recorded(world());
    const speech = new ScriptedSpeech(ok('nada'));
    const transcribed = await new TranscribeService(w.recordings, w.model, speech).execute(
      'rec-t1',
    );
    expect([transcribed, w.recordings.read('rec-t1')]).toStrictEqual([
      fail({
        code: 'model-missing',
        message:
          'O modelo de fala ainda não foi baixado. Baixe em Configurações → Transcrição; a gravação fica guardada lá.',
      }),
      ok({
        version: 1,
        ...RECORDING,
        status: 'failed',
        error: {
          code: 'model-missing',
          message:
            'O modelo de fala ainda não foi baixado. Baixe em Configurações → Transcrição; a gravação fica guardada lá.',
        }.message,
      }),
    ]);
  });

  test('[TRAN0-BUS-U03] a model that cannot hear keeps the reason in the recording', async () => {
    const w = recorded(ready());
    const broken = {
      code: 'speech-failed',
      message: 'O modelo de fala não conseguiu ouvir: sem memória',
    };
    const speech = new ScriptedSpeech(fail(broken));
    const transcribed = await new TranscribeService(w.recordings, w.model, speech).execute(
      'rec-t1',
    );
    expect([transcribed, w.recordings.read('rec-t1')]).toStrictEqual([
      fail(broken),
      ok({ version: 1, ...RECORDING, status: 'failed', error: broken.message }),
    ]);
  });

  test('[TRAN0-BUS-U04] refuses a recording that is already being transcribed', async () => {
    const w = recorded(ready());
    w.recordings.save({ version: 1, ...RECORDING, status: 'transcribing' });
    const speech = new ScriptedSpeech(ok('nada'));
    expect(
      await new TranscribeService(w.recordings, w.model, speech).execute('rec-t1'),
    ).toStrictEqual(fail({ code: 'busy', message: 'Essa gravação já está sendo transcrita.' }));
  });
});
