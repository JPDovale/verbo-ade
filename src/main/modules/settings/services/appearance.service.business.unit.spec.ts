import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from './appearance.service';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-appearance-'));
  roots.push(dir);
  return dir;
}

/** Uma pasta de configuração com o `config/appearance.yaml` dado. */
function configured(text: string): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/appearance.yaml'), text);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function service(dir: string): AppearanceService {
  return new AppearanceService(new LayoutRepository(new FsAdapter(dir)));
}

describe('AppearanceService', () => {
  test('[SEAPPS-BUS-U01] answers the appearance saved in config/appearance.yaml', () => {
    expect(service(configured('version: 1\ntheme: escuro\n')).execute()).toStrictEqual({
      ok: true,
      value: { theme: 'escuro' },
    });
  });

  test('[SEAPPS-BUS-U02] without an appearance saved, the default one', () => {
    expect(service(configured('version: 1\n')).execute()).toStrictEqual({ ok: true, value: {} });
    expect(service(root()).execute()).toStrictEqual({ ok: true, value: {} });
  });

  test('[SEAPPS-BUS-U03] an invalid config/appearance.yaml is the failure', () => {
    expect(service(configured('version: 1\ntheme: Escuro\n')).execute()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message:
          'config/appearance.yaml: theme: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });
});
