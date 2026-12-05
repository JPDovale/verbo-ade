import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SettingsRepository } from '../repositories/settings.repository';
import { SaveService } from './save.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const repo = mkdtempSync(join(tmpdir(), 'verbo-commands-save-'));
  roots.push(repo);
  const settings = new SettingsRepository(new FsAdapter('/'));
  return { repo, settings, service: new SaveService(settings) };
}

describe('SaveService', () => {
  test('[CMSAVS-BUS-U01] writes the queue of the project, which is what is read from then on', () => {
    const w = world();
    const queue = { concurrency: 2, queued: ['go test ./...'] };
    expect(w.service.execute(w.repo, queue)).toStrictEqual({ ok: true, value: queue });
    expect(w.settings.read(w.repo)).toStrictEqual({ ok: true, value: queue });
  });
});
