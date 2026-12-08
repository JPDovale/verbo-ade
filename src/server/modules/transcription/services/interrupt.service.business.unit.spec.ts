import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { InterruptService } from './interrupt.service';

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

describe('InterruptService', () => {
  test('[INTERR-BUS-U01] marks as interrupted the recordings in the given states, and says how many', () => {
    const w = recorded(world());
    expect([
      new InterruptService(w.recordings).execute(['recording']),
      w.recordings.read('rec-t1'),
    ]).toStrictEqual([ok(1), ok({ version: 1, ...RECORDING, status: 'interrupted' })]);
  });

  test('[INTERR-BUS-U02] leaves the others alone', () => {
    const w = recorded(world());
    expect([
      new InterruptService(w.recordings).execute(['transcribing']),
      w.recordings.read('rec-t1'),
    ]).toStrictEqual([ok(0), ok({ version: 1, ...RECORDING })]);
  });
});
