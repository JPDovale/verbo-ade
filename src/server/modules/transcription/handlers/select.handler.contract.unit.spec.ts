import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { SelectService } from '../services/select.service';
import { SelectHandler } from './select.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com os modelos de fala nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return { model: new ModelRepository(new FsAdapter(dir)) };
}

describe('SelectHandler (contract)', () => {
  test('[SELECT-CTR-U01] the answer is the one the contract says', async () => {
    const w = world();
    expect(
      await dispatch(new SelectHandler(new SelectService(w.model)), {
        model: 'whisper-large-v3-turbo',
      }),
    ).toStrictEqual(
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
    );
  });
});
