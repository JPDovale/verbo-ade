import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SettingsRepository } from '../repositories/settings.repository';
import { SettingsService } from './settings.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const repo = mkdtempSync(join(tmpdir(), 'verbo-commands-settings-service-'));
  roots.push(repo);
  const settings = new SettingsRepository(new FsAdapter('/'));
  return { repo, settings, service: new SettingsService(settings) };
}

describe('SettingsService', () => {
  test('[CMSETS-BUS-U01] the queue of the project: the default while there is no file, then what was written', () => {
    const w = world();
    expect(w.service.execute(w.repo)).toStrictEqual({
      ok: true,
      value: { concurrency: 1, queued: [] },
    });
    w.settings.write(w.repo, { concurrency: 3, queued: ['cargo test'] });
    expect(w.service.execute(w.repo)).toStrictEqual({
      ok: true,
      value: { concurrency: 3, queued: ['cargo test'] },
    });
  });
});
