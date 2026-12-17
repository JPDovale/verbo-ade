import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { RemoveService } from './remove.service';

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

describe('RemoveService', () => {
  test('[REMO0-BUS-U01] waits while the recording is being transcribed', () => {
    const w = recorded(world());
    expect([
      w.recordings.save({ version: 1, ...RECORDING, status: 'transcribing' }).ok,
      new RemoveService(w.recordings, new HeardRepository()).execute('rec-t1'),
    ]).toStrictEqual([
      true,
      fail({ code: 'busy', message: 'Essa gravação está sendo transcrita: espere terminar.' }),
    ]);
  });

  test('[REMO0-BUS-U02] deletes a recording that is not being transcribed', () => {
    const w = recorded(world());
    expect([
      new RemoveService(w.recordings, new HeardRepository()).execute('rec-t1'),
      w.recordings.list(),
    ]).toStrictEqual([ok('rec-t1'), ok([])]);
  });

  test('[REMO0-BUS-U03] deleting forgets what was heard of the recording', () => {
    const w = recorded(world());
    const heard = new HeardRepository();
    heard.join('rec-t1', 0, Int16Array.of(1, 2));
    expect([new RemoveService(w.recordings, heard).execute('rec-t1'), heard.size()]).toStrictEqual([
      ok('rec-t1'),
      0,
    ]);
  });
});
