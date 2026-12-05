import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { FontHandler } from './font.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-font-handler-'));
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

function handler(dir: string): FontHandler {
  return new FontHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('FontHandler', () => {
  test('[SEFONH-BUS-U01] changes the font through the service and answers the new appearance', async () => {
    const dir = configured('version: 1\n');
    expect(await handler(dir).handle({ font: 'Fira Sans' })).toStrictEqual({
      ok: true,
      value: { font: 'Fira Sans' },
    });
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\nfont: Fira Sans\n',
    );
  });

  test('[SEFONH-BUS-U03] null goes back to the default font', async () => {
    const dir = configured('version: 1\ntheme: nord\nfont: Fira Sans\n');
    expect(await handler(dir).handle({ font: null })).toStrictEqual({
      ok: true,
      value: { theme: 'nord' },
    });
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\ntheme: nord\n',
    );
  });

  test('[SEFONH-BUS-U02] a failure of the service is the answer', async () => {
    expect(await handler(configured('version: 0\n')).handle({ font: 'Fira Sans' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
