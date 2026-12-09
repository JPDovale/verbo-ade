import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { GlassHandler } from './glass.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-glass-handler-'));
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

function handler(dir: string): GlassHandler {
  return new GlassHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('GlassHandler', () => {
  test('[SEGLAH-BUS-U01] changes the glass through the service, keeping the rest, and answers the new appearance', async () => {
    const dir = configured('version: 1\ntheme: nord\n');
    expect(await handler(dir).handle({ glass: { transparency: 40, blur: 70 } })).toStrictEqual({
      ok: true,
      value: { theme: 'nord', glass: { transparency: 40, blur: 70 } },
    });
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\ntheme: nord\nglass:\n  transparency: 40\n  blur: 70\n',
    );
  });

  test('[SEGLAH-BUS-U02] a failure of the service is the answer', async () => {
    expect(
      await handler(configured('version: 0\n')).handle({ glass: { transparency: 0, blur: 0 } }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
