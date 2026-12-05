import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { ComposerService } from '../services/composer.service';
import { ComposerHandler } from './composer.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-composer-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de configuração com o `config/composer.yaml` dado (sem texto, um só com a versão). */
function configured(text = 'version: 1\n'): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/composer.yaml'), text);
  return dir;
}

function repository(config: string): ComposerRepository {
  return new ComposerRepository(new FsAdapter(config), new FsAdapter(root()));
}

function handler(config: string): ComposerHandler {
  return new ComposerHandler(new ComposerService(repository(config)));
}

describe('ComposerHandler', () => {
  test('[STCMPH-BUS-U01] answers the saved choices through the service', async () => {
    expect(
      await handler(configured('version: 1\nmodel: gpt-6.2-astra\n')).handle({}),
    ).toStrictEqual({
      ok: true,
      value: { model: 'gpt-6.2-astra' },
    });
  });

  test('[STCMPH-BUS-U02] a failure of the service is the answer', async () => {
    expect(await handler(configured('version: 0\n')).handle({})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/composer.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
