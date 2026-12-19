import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { ModelRepository } from '../repositories/model.repository';
import { SelectService } from './select.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com os modelos de fala nela e os avisos anotados. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  const transport = new RecordedMock();
  return { documents, transport, model: new ModelRepository(documents, transport) };
}

describe('SelectService', () => {
  test('[SELE0-BUS-U01] keeps the choice, even of a model not downloaded yet, and tells the clients', () => {
    const w = world();
    expect([
      new SelectService(w.model).execute('whisper-large-v3-turbo'),
      w.documents.readData('transcription.yaml'),
      w.transport.published,
    ]).toStrictEqual([
      ok({
        selected: 'whisper-large-v3-turbo',
        models: [
          {
            id: 'parakeet-tdt-0.6b-v3',
            name: 'Parakeet TDT 0.6B v3',
            status: 'missing',
            received: 0,
            total: 670576784,
            error: null,
          },
          {
            id: 'whisper-large-v3-turbo',
            name: 'Whisper large-v3-turbo',
            status: 'missing',
            received: 0,
            total: 1036613791,
            error: null,
          },
        ],
      }),
      ok({ version: 1, model: 'whisper-large-v3-turbo' }),
      [{ name: transcriptionEvents.changed.channel, data: {} }],
    ]);
  });

  test('[SELE0-BUS-U02] says why the choice was not kept', () => {
    const w = world();
    w.documents.writeText('transcription.yaml/inside', 'x');
    const chosen = new SelectService(w.model).execute('whisper-large-v3-turbo');
    expect([chosen.ok, !chosen.ok && chosen.error.code, w.transport.published]).toStrictEqual([
      false,
      'io-failed',
      [],
    ]);
  });
});
