import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as ScriptedSpeech } from '../../../shared/providers/speech/mocks/scripted.mock';
import { HeardRepository } from '../repositories/heard.repository';
import { ModelRepository } from '../repositories/model.repository';
import { RecordingsRepository } from '../repositories/recordings.repository';
import { AppendService } from '../services/append.service';
import { ListenService } from '../services/listen.service';
import { AppendHandler } from './append.handler';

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

describe('AppendHandler (validation)', () => {
  test('[APPEND-VAL-U01] refuses an input the contract does not take', async () => {
    const w = world();
    const refused = await dispatch(
      new AppendHandler(
        new AppendService(
          w.recordings,
          new ListenService(w.recordings, w.model, new HeardRepository(), new ScriptedSpeech()),
        ),
      ),
      {
        id: 'rec-t1',
        sequence: 1,
        data: '',
      },
    );
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });
});
