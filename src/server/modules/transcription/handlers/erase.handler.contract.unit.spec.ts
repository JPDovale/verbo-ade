import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { EraseService } from '../services/erase.service';
import { EraseHandler } from './erase.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, sem nenhum modelo. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return { model: new ModelRepository(new FsAdapter(dir)) };
}

describe('EraseHandler (contract)', () => {
  test('[ERASE-CTR-U01] the answer is the one the contract says', async () => {
    const w = world();
    expect(
      await dispatch(new EraseHandler(new EraseService(w.model)), {
        model: 'parakeet-tdt-0.6b-v3',
      }),
    ).toStrictEqual(
      ok({
        id: 'parakeet-tdt-0.6b-v3',
        name: 'Parakeet TDT 0.6B v3',
        status: 'missing',
        received: 0,
        total: 670576784,
        error: null,
      }),
    );
  });
});
