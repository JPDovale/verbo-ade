import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { encodePcm } from '../../../../shared/kernel/pcm';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { RecordedMock as RecordedTransport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { CancelService } from './cancel.service';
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
    heard: new HeardRepository(),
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

/** Um pedaço de 2 s de voz, sem respiro (o corte cai no começo da janela de 15 s a 25 s). */
const VOICE = encodePcm(new Int16Array(32_000).fill(1000));

/** Um pedaço de 1 s de voz. */
const SECOND = encodePcm(new Int16Array(16_000).fill(1000));

/** Com a gravação `rec-t1` guardada. */
function recorded<W extends ReturnType<typeof world>>(w: W): W {
  w.recordings.save({ version: 1, ...RECORDING });
  return w;
}

/** Deixa seguir o trabalho de fundo que já pode andar (o modelo de mentira responde na hora). */
function settled(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** Manda `count` pedaços de 2 s de voz, a partir do número `from`. */
function speak(listen: ListenService, count: number, from = 0) {
  return Array.from({ length: count }, (_, index) => listen.execute('rec-t1', from + index, VOICE));
}

/** Um ouvido que diz o tamanho de cada trecho que ouviu: o texto mostra o que foi a cada vez. */
function sizes(): ScriptedSpeech {
  return new ScriptedSpeech((samples) => ok(samples.map((size) => `t${String(size)}`).join(' ')));
}

/** O que o ouvido dá para a prévia de um, dois e três pedaços de 2 s: o texto que cresce na ordem. */
const WORDS = new Map([
  [32_000, 'a'],
  [64_000, 'a b'],
  [96_000, 'a b c'],
]);

describe('ListenService', () => {
  test('[LISTEN-BUS-U01] sends no closed segment to the model while the open segment has up to 25 s, only its preview', async () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speak(listen, 12);
    const appended = listen.execute('rec-t1', 12, SECOND);
    await settled();
    expect([appended, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      ok(true),
      [[32_000], [400_000]],
    ]);
  });

  test('[LISTEN-BUS-U02] hears the segment that closed and keeps its text', async () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speak(listen, 13);
    await settled();
    expect([speech.heard.map((heard) => heard.samples), w.heard.take('rec-t1')]).toStrictEqual([
      [[32_000], [240_800], [175_200]],
      {
        sequences: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        open: new Int16Array(175_200).fill(1000),
        texts: ['olá'],
        waiting: [],
        hearing: undefined,
        valid: true,
        cuts: 1,
        preview: { text: 'olá', asked: false, cuts: 1, samples: 175_200, owed: false },
      },
    ]);
  });

  test('[LISTEN-BUS-U03] with two closed segments, sends the second only after the first', async () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speech.hold();
    speak(listen, 21);
    const during = speech.heard.map((heard) => heard.samples);
    speech.release();
    await settled();
    expect([during, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      [[32_000], [240_800]],
      [[32_000], [240_800], [240_800], [190_400]],
    ]);
  });

  test('[LISTEN-BUS-U04] hears nothing of a recording that is not on air', () => {
    const w = recorded(ready());
    w.recordings.save({ version: 1, ...RECORDING, status: 'interrupted' });
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    expect([speak(listen, 13).at(-1), speech.loaded, speech.heard, w.heard.size()]).toStrictEqual([
      ok(false),
      [],
      [],
      0,
    ]);
  });

  test('[LISTEN-BUS-U05] hears nothing without the model', () => {
    const w = recorded(world());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    expect([speak(listen, 13).at(-1), speech.loaded, speech.heard, w.heard.size()]).toStrictEqual([
      ok(false),
      [],
      [],
      0,
    ]);
  });

  test('[LISTEN-BUS-U06] an error of the model invalidates the state, leaving the recording as it was', async () => {
    const w = recorded(ready());
    const broken = {
      code: 'speech-failed',
      message: 'O modelo de fala não conseguiu ouvir: sem memória',
    };
    const speech = new ScriptedSpeech(fail(broken));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speak(listen, 13);
    await settled();
    expect([w.heard.take('rec-t1')?.valid, w.recordings.read('rec-t1')]).toStrictEqual([
      false,
      ok({ version: 1, ...RECORDING }),
    ]);
  });

  test('[LISTEN-BUS-U07] keeps the model in memory at each piece', () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speak(listen, 3);
    expect([
      speech.loaded.map((loaded) => loaded.rate),
      ok(speech.loaded.at(0)?.files),
    ]).toStrictEqual([[16_000, 16_000, 16_000], w.model.files('parakeet-tdt-0.6b-v3')]);
  });

  test('[LISTEN-BUS-U08] tells the clients the text of the closed segments, in order, and then the preview of the open one', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = sizes();
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    speak(listen, 13);
    await settled();
    speak(listen, 8, 13);
    await settled();
    expect(transport.published).toStrictEqual([
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 't240800 t175200' } },
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 't240800 t240800 t190400' } },
    ]);
  });

  test('[LISTEN-BUS-U09] a segment the model fails on tells the clients nothing', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = new ScriptedSpeech(fail({ code: 'speech-failed', message: 'sem memória' }));
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    speak(listen, 13);
    await settled();
    expect([speech.heard.length, transport.published]).toStrictEqual([2, []]);
  });

  test('[LISTEN-BUS-U10] a segment that comes back after the recording was cancelled tells nothing and sends no other', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const heard = new HeardRepository(transport);
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, heard, speech);
    speech.hold();
    speak(listen, 21);
    const cancelled = new CancelService(w.recordings, heard).execute('rec-t1');
    speech.release();
    await settled();
    expect([
      cancelled.ok,
      speech.heard.map((segment) => segment.samples),
      transport.published,
      heard.size(),
    ]).toStrictEqual([true, [[32_000], [240_800]], [], 0]);
  });

  test('[LISTEN-BUS-U11] the first piece of 2 s already tells the clients its text', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = sizes();
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    const appended = listen.execute('rec-t1', 0, VOICE);
    await settled();
    expect([appended, transport.published]).toStrictEqual([
      ok(true),
      [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 't32000' } }],
    ]);
  });

  test('[LISTEN-BUS-U12] each piece tells a text that grows in order', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = new ScriptedSpeech((samples) =>
      ok(samples.map((size) => WORDS.get(size)).join(' ')),
    );
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    listen.execute('rec-t1', 0, VOICE);
    await settled();
    listen.execute('rec-t1', 1, VOICE);
    await settled();
    listen.execute('rec-t1', 2, VOICE);
    await settled();
    expect(transport.published.map((event) => event.data)).toStrictEqual([
      { id: 'rec-t1', text: 'a' },
      { id: 'rec-t1', text: 'a b' },
      { id: 'rec-t1', text: 'a b c' },
    ]);
  });

  test('[LISTEN-BUS-U13] pieces that come with a preview on air send no other, and when it comes back one goes with the whole open segment', async () => {
    const w = recorded(ready());
    const speech = sizes();
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speech.hold();
    speak(listen, 5);
    const during = speech.heard.map((heard) => heard.samples);
    speech.release();
    await settled();
    expect([during, speech.heard.map((heard) => heard.samples)]).toStrictEqual([
      [[32_000]],
      [[32_000], [160_000]],
    ]);
  });

  test('[LISTEN-BUS-U14] a segment that closes goes to the model before any other preview, and no text told skips it', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = sizes();
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    speech.hold();
    speak(listen, 13);
    const during = speech.heard.map((heard) => heard.samples);
    speech.release();
    await settled();
    expect([during, speech.heard.map((heard) => heard.samples), transport.published]).toStrictEqual(
      [
        [[32_000], [240_800]],
        [[32_000], [240_800], [175_200]],
        [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 't240800 t175200' } }],
      ],
    );
  });

  test('[LISTEN-BUS-U15] a preview that comes back after a cut is dropped', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = sizes();
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    listen.execute('rec-t1', 0, VOICE);
    speech.hold();
    speak(listen, 12, 1);
    await settled();
    const old = [...transport.published];
    speech.release();
    await settled();
    expect([old, transport.published]).toStrictEqual([
      [],
      [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 't240800 t175200' } }],
    ]);
  });

  test('[LISTEN-BUS-U16] a preview the model fails on does not invalidate what was heard and tells nothing', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const heard = new HeardRepository(transport);
    const speech = new ScriptedSpeech(fail({ code: 'speech-failed', message: 'sem memória' }));
    const listen = new ListenService(w.recordings, w.model, heard, speech);
    speak(listen, 2);
    await settled();
    expect([
      speech.heard.map((segment) => segment.samples),
      transport.published,
      heard.take('rec-t1')?.valid,
    ]).toStrictEqual([[[32_000], [64_000]], [], true]);
  });

  test('[LISTEN-BUS-U17] a preview that comes back after the recording was cancelled tells nothing and sends no other', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const heard = new HeardRepository(transport);
    const speech = sizes();
    const listen = new ListenService(w.recordings, w.model, heard, speech);
    speech.hold();
    speak(listen, 2);
    const cancelled = new CancelService(w.recordings, heard).execute('rec-t1');
    speech.release();
    await settled();
    expect([
      cancelled.ok,
      speech.heard.map((segment) => segment.samples),
      transport.published,
      heard.size(),
    ]).toStrictEqual([true, [[32_000]], [], 0]);
  });

  test('[LISTEN-BUS-U18] hears with the model of its start even after the choice changes', async () => {
    const w = recorded(ready());
    ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'].forEach((name) =>
      w.documents.writeText(`models/whisper-large-v3-turbo-int8/${name}`, 'x'),
    );
    w.model.select('whisper-large-v3-turbo');
    w.model.hold('whisper-large-v3-turbo');
    w.model.select('parakeet-tdt-0.6b-v3');
    const speech = new ScriptedSpeech(ok('olá'));
    speak(new ListenService(w.recordings, w.model, w.heard, speech), 2);
    await settled();
    expect([
      speech.loaded.map((loaded) => loaded.files.family),
      speech.heard.map((heard) => heard.files.family),
      ok(speech.heard.at(0)?.files),
    ]).toStrictEqual([
      ['whisper', 'whisper'],
      ['whisper', 'whisper'],
      w.model.files('whisper-large-v3-turbo'),
    ]);
  });
});
