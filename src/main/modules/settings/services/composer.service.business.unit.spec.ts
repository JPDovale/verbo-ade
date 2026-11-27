import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { ComposerService } from './composer.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-composer-service-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O service sobre a pasta de configuração dada e uma privada vazia. */
function serviceOn(config: string): ComposerService {
  return new ComposerService(new ComposerRepository(new FsAdapter(config), new FsAdapter(root())));
}

/** O service sobre uma pasta de configuração com o `config/composer.yaml` dado. */
function service(choices: string): ComposerService {
  const config = root();
  mkdirSync(join(config, 'config'));
  writeFileSync(join(config, 'config/composer.yaml'), choices);
  return serviceOn(config);
}

describe('ComposerService', () => {
  test('[STCMPS-BUS-U01] answers the saved choices (none without a file)', () => {
    expect(serviceOn(root()).execute()).toStrictEqual({ ok: true, value: {} });
    expect(service('version: 1\nmodel: claude-haiku-5-5\n').execute()).toStrictEqual({
      ok: true,
      value: { model: 'claude-haiku-5-5' },
    });
  });

  test('[STCMPS-BUS-U02] an invalid file is the failure', () => {
    expect(service('version: 2\n').execute()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/composer.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
