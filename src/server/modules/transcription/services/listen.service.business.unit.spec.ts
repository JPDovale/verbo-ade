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

describe('ListenService', () => {
  test('[LISTEN-BUS-U01] hears nothing while the open segment has up to 25 s', () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speak(listen, 12);
    expect([listen.execute('rec-t1', 12, SECOND), speech.heard]).toStrictEqual([ok(true), []]);
  });

  test('[LISTEN-BUS-U02] hears the segment that closed and keeps its text', async () => {
    const w = recorded(ready());
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, w.heard, speech);
    speak(listen, 13);
    await settled();
    expect([speech.heard.map((heard) => heard.samples), w.heard.take('rec-t1')]).toStrictEqual([
      [[240_800]],
      {
        sequences: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        open: new Int16Array(175_200).fill(1000),
        texts: ['olá'],
        waiting: [],
        hearing: undefined,
        valid: true,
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
      [[240_800]],
      [[240_800], [240_800]],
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
    ]).toStrictEqual([[16_000, 16_000, 16_000], w.model.files()]);
  });

  test('[LISTEN-BUS-U08] each segment heard tells the clients the text of the recording', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = new ScriptedSpeech(ok('olá'));
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    speak(listen, 21);
    await settled();
    expect(transport.published).toStrictEqual([
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá' } },
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá olá' } },
    ]);
  });

  test('[LISTEN-BUS-U09] a segment the model fails on tells the clients nothing', async () => {
    const w = recorded(ready());
    const transport = new RecordedTransport();
    const speech = new ScriptedSpeech(fail({ code: 'speech-failed', message: 'sem memória' }));
    const listen = new ListenService(w.recordings, w.model, new HeardRepository(transport), speech);
    speak(listen, 13);
    await settled();
    expect([speech.heard.length, transport.published]).toStrictEqual([1, []]);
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
    ]).toStrictEqual([true, [[240_800]], [], 0]);
  });
});
