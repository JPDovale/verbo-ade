import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { InterruptService } from './interrupt.service';
import { StartService } from './start.service';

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

describe('StartService', () => {
  test('[STAR3-BUS-U01] interrupts the recording that was still going and starts another', () => {
    const w = world();
    expect([
      w.recordings.save({ version: 1, ...RECORDING, id: 'rec-old' }).ok,
      new StartService(
        w.recordings,
        new InterruptService(w.recordings),
        new FixedClock(),
      ).execute(),
      w.recordings.read('rec-old'),
    ]).toStrictEqual([
      true,
      ok({
        id: 'rec-t1',
        startedAt: '2026-11-26T12:00:00.000Z',
        seconds: 0,
        status: 'recording',
        text: '',
        error: null,
      }),
      ok({ version: 1, ...RECORDING, id: 'rec-old', status: 'interrupted' }),
    ]);
  });
});
