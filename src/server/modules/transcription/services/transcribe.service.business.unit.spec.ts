import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { encodePcm } from '../../../../shared/kernel/pcm';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { RecordedMock as RecordedTransport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { AppendService } from './append.service';
import { ListenService } from './listen.service';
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

/** Os dois modelos de fala inteiros na pasta. */
function both() {
  const w = ready();
  ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'].forEach((name) =>
    w.documents.writeText(`models/whisper-large-v3-turbo-int8/${name}`, 'x'),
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

/** Um pedaço de 2 s de voz, sem respiro (cada corte cai no começo da janela de 15 s a 25 s). */
const VOICE = encodePcm(new Int16Array(32_000).fill(1000));

/** Um ouvido que diz o tamanho de cada trecho que ouviu: o texto mostra os cortes de cada caminho. */
function sizes(): ScriptedSpeech {
  return new ScriptedSpeech(said);
}

/** O texto que o ouvido de `sizes` dá: o tamanho de cada trecho. */
function said(samples: readonly number[]): Result<string, AppError> {
  return ok(samples.map((size) => `t${String(size)}`).join(' '));
}

/** O ouvido de `sizes`, mas as primeiras respostas são as dadas, na ordem. */
function scripted(replies: Result<string, AppError>[]): ScriptedSpeech {
  return new ScriptedSpeech((samples) => replies.shift() ?? said(samples));
}

/** O erro do modelo de fala nos casos em que ele falha. */
const BROKEN = {
  code: 'speech-failed',
  message: 'O modelo de fala não conseguiu ouvir: sem memória',
};

/**
 * A gravação `rec-t1` no ar, ouvida enquanto grava: `speak` manda pedaços de 2 s de voz (pelo
 * serviço que os grava e os ouve) e `transcribe` é o que para a gravação. Com `transport`, o texto
 * de cada trecho ouvido é avisado nele.
 */
function listening(
  w: ReturnType<typeof world>,
  speech: ScriptedSpeech,
  transport?: RecordedTransport,
) {
  w.recordings.save({ version: 1, ...RECORDING });
  const heard = new HeardRepository(transport);
  const append = new AppendService(
    w.recordings,
    new ListenService(w.recordings, w.model, heard, speech),
  );
  return {
    speak: (count: number, from = 0) =>
      Array.from({ length: count }, (_, index) => append.execute('rec-t1', from + index, VOICE)),
    transcribe: new TranscribeService(w.recordings, w.model, speech, heard),
  };
}

/** Deixa seguir o trabalho de fundo que já pode andar (o modelo de mentira responde na hora). */
function settled(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

describe('TranscribeService', () => {
  test('[TRAN0-BUS-U01] transcribes all the audio of the recording and keeps the text', async () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá, mundo'));
    const transcribed = await new TranscribeService(
      w.recordings,
      w.model,
      speech,
      new HeardRepository(),
    ).execute('rec-t1');
    expect([transcribed, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      ok({ ...RECORDING, status: 'transcribed', text: 'olá, mundo' }),
      [[2]],
    ]);
  });

  test('[TRAN0-BUS-U02] without the model, the recording stays saved as failed', async () => {
    const w = recorded(world());
    const speech = new ScriptedSpeech(ok('nada'));
    const transcribed = await new TranscribeService(
      w.recordings,
      w.model,
      speech,
      new HeardRepository(),
    ).execute('rec-t1');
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
    const transcribed = await new TranscribeService(
      w.recordings,
      w.model,
      speech,
      new HeardRepository(),
    ).execute('rec-t1');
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
      await new TranscribeService(w.recordings, w.model, speech, new HeardRepository()).execute(
        'rec-t1',
      ),
    ).toStrictEqual(fail({ code: 'busy', message: 'Essa gravação já está sendo transcrita.' }));
  });

  test('[TRAN0-BUS-U05] with what was heard while recording, hears only the rest', async () => {
    const w = ready();
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    expect([
      await recording.transcribe.execute('rec-t1'),
      speech.heard.map((heard) => heard.samples),
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t190400' }),
      [[32_000], [240_800], [240_800], [190_400], [190_400]],
    ]);
  });

  test('[TRAN0-BUS-U06] waits for the segment being heard and takes the waiting one, hearing it once', async () => {
    const w = ready();
    const speech = sizes();
    const recording = listening(w, speech);
    speech.hold();
    recording.speak(21);
    const transcribing = recording.transcribe.execute('rec-t1');
    const during = speech.heard.map((heard) => heard.samples);
    speech.release();
    expect([during, await transcribing, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      [[32_000], [240_800]],
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t190400' }),
      [[32_000], [240_800], [240_800, 190_400]],
    ]);
  });

  test('[TRAN0-BUS-U07] a piece on disk that was not heard makes it hear everything again', async () => {
    const w = ready();
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    w.recordings.addChunk('rec-t1', 21, VOICE);
    expect([
      await recording.transcribe.execute('rec-t1'),
      speech.heard.at(-1)?.samples,
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t222400' }),
      [240_800, 240_800, 222_400],
    ]);
  });

  test('[TRAN0-BUS-U08] a heard piece missing from the disk makes it hear everything again', async () => {
    const w = ready();
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    w.documents.remove('recordings/rec-t1/chunks/000020.pcm');
    expect([
      await recording.transcribe.execute('rec-t1'),
      speech.heard.at(-1)?.samples,
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t399200' }),
      [240_800, 399_200],
    ]);
  });

  test('[TRAN0-BUS-U09] a piece after the last closed segment goes in the rest, with the text of the whole audio', async () => {
    const w = ready();
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    recording.speak(1, 21);
    const transcribed = ok({
      ...RECORDING,
      seconds: 44,
      status: 'transcribed',
      text: 't240800 t240800 t222400',
    });
    expect([
      await recording.transcribe.execute('rec-t1'),
      await recording.transcribe.execute('rec-t1'),
      speech.heard.map((heard) => heard.samples),
    ]).toStrictEqual([
      transcribed,
      transcribed,
      [
        [32_000],
        [240_800],
        [240_800],
        [190_400],
        [222_400],
        [222_400],
        [240_800, 240_800, 222_400],
      ],
    ]);
  });

  test('[TRAN0-BUS-U10] transcribing an interrupted recording again hears everything', async () => {
    const w = ready();
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    w.recordings.save({ version: 1, ...RECORDING, seconds: 42, status: 'interrupted' });
    expect([
      await recording.transcribe.execute('rec-t1'),
      speech.heard.at(-1)?.samples,
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t190400' }),
      [240_800, 240_800, 190_400],
    ]);
  });

  test('[TRAN0-BUS-U11] an error of the model while recording makes it hear everything again', async () => {
    const w = ready();
    const speech = scripted([ok('t32000'), fail(BROKEN)]);
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    expect([
      await recording.transcribe.execute('rec-t1'),
      speech.heard.map((heard) => heard.samples),
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t190400' }),
      [[32_000], [240_800], [240_800, 240_800, 190_400]],
    ]);
  });

  test('[TRAN0-BUS-U12] the segment being heard failing after the stop makes it hear everything again', async () => {
    const w = ready();
    const speech = scripted([ok('t32000'), fail(BROKEN)]);
    const recording = listening(w, speech);
    speech.hold();
    recording.speak(21);
    const transcribing = recording.transcribe.execute('rec-t1');
    const during = speech.heard.map((heard) => heard.samples);
    speech.release();
    expect([during, await transcribing, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      [[32_000], [240_800]],
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t190400' }),
      [[32_000], [240_800], [240_800, 240_800, 190_400]],
    ]);
  });

  test('[TRAN0-BUS-U13] the rest failing keeps the reason in the recording', async () => {
    const w = ready();
    const speech = scripted([
      ok('t32000'),
      ok('t240800'),
      ok('t240800'),
      ok('t190400'),
      fail(BROKEN),
    ]);
    const recording = listening(w, speech);
    recording.speak(21);
    await settled();
    expect([
      await recording.transcribe.execute('rec-t1'),
      w.recordings.read('rec-t1'),
      speech.heard.map((heard) => heard.samples),
    ]).toStrictEqual([
      fail(BROKEN),
      ok({ version: 1, ...RECORDING, seconds: 42, status: 'failed', error: BROKEN.message }),
      [[32_000], [240_800], [240_800], [190_400], [190_400]],
    ]);
  });

  test('[TRAN0-BUS-U14] the last text heard while recording starts the final text, which is the one of hearing everything', async () => {
    const w = ready();
    const speech = sizes();
    const transport = new RecordedTransport();
    const recording = listening(w, speech, transport);
    recording.speak(21);
    await settled();
    const partial = transport.published.at(-1);
    const transcribed = ok({
      ...RECORDING,
      seconds: 42,
      status: 'transcribed',
      text: 't240800 t240800 t190400',
    });
    expect([
      partial,
      await recording.transcribe.execute('rec-t1'),
      await recording.transcribe.execute('rec-t1'),
      speech.heard.map((heard) => heard.samples),
    ]).toStrictEqual([
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 't240800 t240800 t190400' } },
      transcribed,
      transcribed,
      [[32_000], [240_800], [240_800], [190_400], [190_400], [240_800, 240_800, 190_400]],
    ]);
  });

  test('[TRAN0-BUS-U15] with previews made while recording, the final text is the one of hearing everything, with no text of any preview', async () => {
    const w = ready();
    const speech = scripted([ok('velha'), ok('t240800'), ok('t240800'), ok('prévia')]);
    const transport = new RecordedTransport();
    const recording = listening(w, speech, transport);
    recording.speak(21);
    await settled();
    const partial = transport.published.at(-1);
    const transcribed = ok({
      ...RECORDING,
      seconds: 42,
      status: 'transcribed',
      text: 't240800 t240800 t190400',
    });
    expect([
      partial,
      await recording.transcribe.execute('rec-t1'),
      await recording.transcribe.execute('rec-t1'),
    ]).toStrictEqual([
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 't240800 t240800 prévia' } },
      transcribed,
      transcribed,
    ]);
  });

  test('[TRAN0-BUS-U16] the recording on air keeps the model of its start to the end, even after the choice changes', async () => {
    const w = both();
    w.model.hold('whisper-large-v3-turbo');
    w.model.select('parakeet-tdt-0.6b-v3');
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(1);
    await settled();
    expect([
      await recording.transcribe.execute('rec-t1'),
      speech.heard.map((heard) => heard.files.family),
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 2, status: 'transcribed', text: 't32000' }),
      ['whisper', 'whisper'],
    ]);
  });

  test('[TRAN0-BUS-U17] transcribing an interrupted recording again uses the model chosen now', async () => {
    const w = both();
    w.model.hold('parakeet-tdt-0.6b-v3');
    w.model.select('whisper-large-v3-turbo');
    recorded(w);
    w.recordings.save({ version: 1, ...RECORDING, status: 'interrupted' });
    const speech = new ScriptedSpeech(ok('olá'));
    const transcribed = await new TranscribeService(
      w.recordings,
      w.model,
      speech,
      new HeardRepository(),
    ).execute('rec-t1');
    expect([transcribed, ok(speech.heard.at(0)?.files)]).toStrictEqual([
      ok({ ...RECORDING, status: 'transcribed', text: 'olá' }),
      w.model.files('whisper-large-v3-turbo'),
    ]);
  });

  test('[TRAN0-BUS-U18] the model of the recording removed midway fails it, and it stays to transcribe again', async () => {
    const w = both();
    w.model.hold('whisper-large-v3-turbo');
    const speech = sizes();
    const recording = listening(w, speech);
    recording.speak(1);
    await settled();
    w.model.erase('whisper-large-v3-turbo');
    expect([
      await recording.transcribe.execute('rec-t1'),
      w.recordings.read('rec-t1'),
    ]).toStrictEqual([
      fail({
        code: 'model-missing',
        message:
          'O modelo de fala ainda não foi baixado. Baixe em Configurações → Transcrição; a gravação fica guardada lá.',
      }),
      ok({
        version: 1,
        ...RECORDING,
        seconds: 2,
        status: 'failed',
        error:
          'O modelo de fala ainda não foi baixado. Baixe em Configurações → Transcrição; a gravação fica guardada lá.',
      }),
    ]);
  });
});
