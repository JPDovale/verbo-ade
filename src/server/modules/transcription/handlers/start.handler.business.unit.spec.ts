import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { InterruptService } from '../services/interrupt.service';
import { PreloadService } from '../services/preload.service';
import { StartService } from '../services/start.service';
import { StartHandler } from './start.handler';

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

describe('StartHandler (business)', () => {
  test('[STAR2-BUS-U01] starts a recording with no audio yet', async () => {
    const w = world();
    const handler = new StartHandler(
      new StartService(
        w.recordings,
        new InterruptService(w.recordings),
        new FixedClock(),
        new PreloadService(new HeardRepository(), w.model, new ScriptedSpeech()),
      ),
    );
    expect([await handler.handle({}), w.recordings.list()]).toStrictEqual([
      ok({
        id: 'rec-t1',
        startedAt: '2026-11-26T12:00:00.000Z',
        seconds: 0,
        status: 'recording',
        text: '',
        error: null,
      }),
      ok([
        {
          version: 1,
          id: 'rec-t1',
          startedAt: '2026-11-26T12:00:00.000Z',
          seconds: 0,
          status: 'recording',
          text: '',
          error: null,
        },
      ]),
    ]);
  });
});
