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

describe('RecordingsRepository', () => {
  test('[RECO4-BUS-U01] keeps the pieces of audio in the order they were recorded', () => {
    const w = recorded(world());
    w.recordings.addChunk('rec-t1', 10, 'AQA=');
    w.recordings.addChunk('rec-t1', 2, 'AgA=');
    expect(w.recordings.chunks('rec-t1')).toStrictEqual(ok([SILENCE, 'AgA=', 'AQA=']));
  });

  test('[RECO4-BUS-U02] the view of a recording leaves the file version out', () => {
    const w = world();
    expect(w.recordings.view({ version: 1, ...RECORDING })).toStrictEqual(RECORDING);
  });

  test('[RECO4-BUS-U03] a broken recording is left out of the list', () => {
    const w = recorded(world());
    w.documents.writeText('recordings/rec-t2/recording.json', '{');
    expect(w.recordings.list()).toStrictEqual(ok([{ version: 1, ...RECORDING }]));
  });
});
