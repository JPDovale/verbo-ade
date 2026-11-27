import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { AppearanceHandler } from './appearance.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-appearance-handler-'));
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

function handler(dir: string): AppearanceHandler {
  return new AppearanceHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('AppearanceHandler', () => {
  test('[SEAPPH-BUS-U01] answers the appearance the service finds', async () => {
    expect(await handler(configured('version: 1\ntheme: escuro\n')).handle({})).toStrictEqual({
      ok: true,
      value: { theme: 'escuro' },
    });
  });

  test('[SEAPPH-BUS-U02] a failure of the service is the answer', async () => {
    expect(await handler(configured('version: 2\n')).handle({})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
