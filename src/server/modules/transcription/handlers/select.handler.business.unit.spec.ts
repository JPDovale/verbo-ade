import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('SelectHandler (business)', () => {
  test('[SELECT-BUS-U01] chooses the model asked, which the dictation uses from then on', async () => {
    const w = world();
    const chosen = await new SelectHandler(new SelectService(w.model)).handle({
      model: 'whisper-large-v3-turbo',
    });
    expect([chosen.ok && chosen.value.selected, w.model.selected()]).toStrictEqual([
      'whisper-large-v3-turbo',
      'whisper-large-v3-turbo',
    ]);
  });
});
