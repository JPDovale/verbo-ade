import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

/** Uma pasta de configuração com o `imago.yaml` dado. */
function configured(text: string): string {
  const dir = root();
  writeFileSync(join(dir, 'imago.yaml'), text);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function service(dir: string): AppearanceService {
  return new AppearanceService(new LayoutRepository(new FsAdapter(dir)));
}

describe('AppearanceService', () => {
  test('[SEAPPS-BUS-U01] answers the appearance saved in imago.yaml', () => {
    expect(
      service(configured('version: 1\nappearance:\n  theme: escuro\n')).execute(),
    ).toStrictEqual({
      ok: true,
      value: { theme: 'escuro' },
    });
  });

  test('[SEAPPS-BUS-U02] without an appearance saved, the default one', () => {
    expect(service(configured('version: 1\n')).execute()).toStrictEqual({ ok: true, value: {} });
    expect(service(root()).execute()).toStrictEqual({ ok: true, value: {} });
  });

  test('[SEAPPS-BUS-U03] an invalid imago.yaml is the failure', () => {
    expect(
      service(configured('version: 1\nappearance:\n  theme: Escuro\n')).execute(),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message:
          'imago.yaml: appearance.theme: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });
});
