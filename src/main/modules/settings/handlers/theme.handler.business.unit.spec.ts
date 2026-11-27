import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { ThemeService } from '../services/theme.service';
import { ThemeHandler } from './theme.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-theme-handler-'));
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

function handler(dir: string): ThemeHandler {
  return new ThemeHandler(new ThemeService(new LayoutRepository(new FsAdapter(dir))));
}

describe('ThemeHandler', () => {
  test('[SETHMH-BUS-U01] changes the theme through the service and answers the new appearance', async () => {
    const dir = configured('version: 1\n');
    expect(await handler(dir).handle({ theme: 'escuro' })).toStrictEqual({
      ok: true,
      value: { theme: 'escuro' },
    });
    expect(readFileSync(join(dir, 'imago.yaml'), 'utf8')).toBe(
      'version: 1\nappearance:\n  theme: escuro\n',
    );
  });

  test('[SETHMH-BUS-U02] a failure of the service is the answer', async () => {
    expect(await handler(configured('version: 2\n')).handle({ theme: 'escuro' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'imago.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
