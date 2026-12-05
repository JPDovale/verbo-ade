import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SettingsRepository } from './settings.repository';

const roots: string[] = [];

/** Um projeto vazio e o repositório, pelo disco a partir da raiz. */
function world() {
  const repo = mkdtempSync(join(tmpdir(), 'verbo-commands-settings-'));
  roots.push(repo);
  return { repo, settings: new SettingsRepository(new FsAdapter('/')) };
}

/** Escreve o `.verbo/commands.yaml` do projeto. */
function file(repo: string, text: string): void {
  mkdirSync(join(repo, '.verbo'), { recursive: true });
  writeFileSync(join(repo, '.verbo', 'commands.yaml'), text);
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('SettingsRepository', () => {
  test('[CMSETR-BUS-U01] without the file, or with an empty one, nothing waits and one runs at a time', () => {
    const w = world();
    const fallback = { ok: true, value: { concurrency: 1, queued: [] } };
    expect(w.settings.read(w.repo)).toStrictEqual(fallback);
    file(w.repo, '');
    expect(w.settings.read(w.repo)).toStrictEqual(fallback);
  });

  test('[CMSETR-BUS-U02] writes the queue in the .verbo of the project and reads it back', () => {
    const w = world();
    const queue = { concurrency: 2, queued: ['pnpm test*', 'vitest'] };
    expect(w.settings.write(w.repo, queue)).toStrictEqual({ ok: true, value: queue });
    expect(readFileSync(join(w.repo, '.verbo', 'commands.yaml'), 'utf8')).toBe(
      'concurrency: 2\nqueued:\n  - pnpm test*\n  - vitest\n',
    );
    expect(w.settings.read(w.repo)).toStrictEqual({ ok: true, value: queue });
  });

  test('[CMSETR-BUS-U03] a file that is not a queue is reported with the file and what is wrong', () => {
    const w = world();
    file(w.repo, 'concurrency: 0\nqueued: [vitest]\n');
    expect(w.settings.read(w.repo)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-commands',
        message: '.verbo/commands.yaml: concurrency: Too small: expected number to be >=1',
      },
    });
  });
});
