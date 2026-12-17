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
import { AppendService } from './append.service';
import { CancelService } from './cancel.service';
import { ListenService } from './listen.service';
import { TranscribeService } from './transcribe.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/**
 * A pasta privada num diretório temporário, com o modelo de fala inteiro nela, e o que se ouviu da
 * gravação no ar avisado no transporte.
 */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'].forEach((name) =>
    documents.writeText(`models/parakeet-tdt-0.6b-v3-int8/${name}`, 'x'),
  );
  const transport = new RecordedTransport();
  const recordings = new RecordingsRepository(documents);
  const heard = new HeardRepository(transport);
  return {
    transport,
    recordings,
    model: new ModelRepository(documents),
    heard,
    cancel: new CancelService(recordings, heard),
  };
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

/** Um pedaço de 2 s de voz, sem respiro. */
const VOICE = encodePcm(new Int16Array(32_000).fill(1000));

/** Um ouvido que diz o tamanho de cada trecho que ouviu. */
function sizes(): ScriptedSpeech {
  return new ScriptedSpeech((samples) =>
    ok(samples.map((size) => `t${String(size)}`).join(' ')),
  );
}

/** Deixa seguir o trabalho de fundo que já pode andar (o modelo de mentira responde na hora). */
function settled(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** A gravação `rec-t1` no ar, com `count` pedaços de 2 s de voz gravados e ouvidos. */
function spoken(w: ReturnType<typeof world>, speech: ScriptedSpeech, count: number) {
  w.recordings.save({ version: 1, ...RECORDING });
  const append = new AppendService(
    w.recordings,
    new ListenService(w.recordings, w.model, w.heard, speech),
  );
  Array.from({ length: count }, (_, index) => append.execute('rec-t1', index, VOICE));
}

describe('CancelService', () => {
  test('[CANC2-BUS-U01] stops the recording on air as interrupted, keeping all the audio', async () => {
    const w = world();
    spoken(w, sizes(), 3);
    await settled();
    expect([
      w.cancel.execute('rec-t1'),
      w.recordings.read('rec-t1'),
      w.recordings.sequences('rec-t1'),
    ]).toStrictEqual([
      ok({ ...RECORDING, seconds: 6, status: 'interrupted' }),
      ok({ version: 1, ...RECORDING, seconds: 6, status: 'interrupted' }),
      ok([0, 1, 2]),
    ]);
  });

  test('[CANC2-BUS-U02] forgets what was heard, and a text heard late tells nothing', () => {
    const w = world();
    spoken(w, sizes(), 3);
    w.cancel.execute('rec-t1');
    const size = w.heard.size();
    w.heard.keep('rec-t1', 'olá');
    expect([size, w.heard.size(), w.transport.published]).toStrictEqual([0, 0, []]);
  });

  test('[CANC2-BUS-U03] an interrupted recording comes back as it is', () => {
    const w = world();
    w.recordings.save({ version: 1, ...RECORDING, seconds: 4, status: 'interrupted' });
    expect([w.cancel.execute('rec-t1'), w.recordings.read('rec-t1')]).toStrictEqual([
      ok({ ...RECORDING, seconds: 4, status: 'interrupted' }),
      ok({ version: 1, ...RECORDING, seconds: 4, status: 'interrupted' }),
    ]);
  });

  test('[CANC2-BUS-U04] waits while the recording is being transcribed', () => {
    const w = world();
    w.recordings.save({ version: 1, ...RECORDING, status: 'transcribing' });
    expect([w.cancel.execute('rec-t1'), w.recordings.read('rec-t1')]).toStrictEqual([
      fail({ code: 'busy', message: 'Essa gravação está sendo transcrita: espere terminar.' }),
      ok({ version: 1, ...RECORDING, status: 'transcribing' }),
    ]);
  });

  test('[CANC2-BUS-U05] refuses a recording that already stopped (transcribed or failed)', () => {
    const transcribed = world();
    const failed = world();
    transcribed.recordings.save({ version: 1, ...RECORDING, status: 'transcribed', text: 'olá' });
    failed.recordings.save({ version: 1, ...RECORDING, status: 'failed', error: 'sem modelo' });
    const stopped = fail({
      code: 'not-recording',
      message: 'Essa gravação já parou de receber áudio.',
    });
    expect([
      transcribed.cancel.execute('rec-t1'),
      failed.cancel.execute('rec-t1'),
    ]).toStrictEqual([stopped, stopped]);
  });

  test('[CANC2-BUS-U06] a recording that does not exist gives the error of reading it', () => {
    const w = world();
    const read = w.recordings.read('rec-t1');
    expect([w.cancel.execute('rec-t1'), read.ok]).toStrictEqual([read, false]);
  });

  test('[CANC2-BUS-U07] transcribing it again hears all the audio on disk and gives the text of the whole recording', async () => {
    const w = world();
    const speech = sizes();
    spoken(w, speech, 21);
    await settled();
    w.cancel.execute('rec-t1');
    const transcribe = new TranscribeService(w.recordings, w.model, speech, w.heard);
    expect([await transcribe.execute('rec-t1'), speech.heard.at(-1)?.samples]).toStrictEqual([
      ok({ ...RECORDING, seconds: 42, status: 'transcribed', text: 't240800 t240800 t190400' }),
      [240_800, 240_800, 190_400],
    ]);
  });
});
