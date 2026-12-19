import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ModelRepository } from '../repositories/model.repository';
import { ModelsService } from '../services/models.service';
import { ModelsHandler } from './models.handler';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pasta privada num diretório temporário, com os modelos de fala nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return { model: new ModelRepository(new FsAdapter(dir)) };
}

describe('ModelsHandler (business)', () => {
  test('[MODELS-BUS-U01] lists both models, none downloaded, with the Parakeet chosen', async () => {
    const w = world();
    const listed = await new ModelsHandler(new ModelsService(w.model)).handle({});
    expect([
      listed.ok && listed.value.selected,
      listed.ok && listed.value.models.map((model) => [model.id, model.status]),
    ]).toStrictEqual([
      'parakeet-tdt-0.6b-v3',
      [
        ['parakeet-tdt-0.6b-v3', 'missing'],
        ['whisper-large-v3-turbo', 'missing'],
      ],
    ]);
  });

  test('[MODELS-BUS-U02] says the model chosen before', async () => {
    const w = world();
    w.model.select('whisper-large-v3-turbo');
    const listed = await new ModelsHandler(new ModelsService(w.model)).handle({});
    expect(listed.ok && listed.value.selected).toBe('whisper-large-v3-turbo');
  });
});
