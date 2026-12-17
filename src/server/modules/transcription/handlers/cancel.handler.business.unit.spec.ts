import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { HeardRepository } from '../repositories/heard.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { CancelService } from '../services/cancel.service';
import { CancelHandler } from './cancel.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com as gravações nela e o handler sobre elas. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const recordings = new RecordingsRepository(new FsAdapter(dir));
  return {
    recordings,
    handler: new CancelHandler(new CancelService(recordings, new HeardRepository())),
  };
}

/** A gravação `rec-t1`, começada às 12h e ainda gravando. */
const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 2,
  status: 'recording',
  text: '',
  error: null,
} as const;

describe('CancelHandler (business)', () => {
  test('[CANC1-BUS-U01] gives back the recording, interrupted', async () => {
    const w = world();
    w.recordings.save({ version: 1, ...RECORDING });
    expect([await w.handler.handle({ id: 'rec-t1' }), w.recordings.read('rec-t1')]).toStrictEqual([
      ok({ ...RECORDING, status: 'interrupted' }),
      ok({ version: 1, ...RECORDING, status: 'interrupted' }),
    ]);
  });

  test('[CANC1-BUS-U02] passes on why it could not cancel', async () => {
    const w = world();
    w.recordings.save({ version: 1, ...RECORDING, status: 'transcribing' });
    const missing = w.recordings.read('rec-t2');
    expect([
      await w.handler.handle({ id: 'rec-t1' }),
      await w.handler.handle({ id: 'rec-t2' }),
      missing.ok,
    ]).toStrictEqual([
      fail({ code: 'busy', message: 'Essa gravação está sendo transcrita: espere terminar.' }),
      missing,
      false,
    ]);
  });
});
