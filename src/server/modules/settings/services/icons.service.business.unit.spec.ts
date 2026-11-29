import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { IconsService } from './icons.service';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-icons-service-'));
  roots.push(dir);
  mkdirSync(join(dir, 'config'));
  mkdirSync(join(dir, 'icons'));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(dir, path), text));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function service(dir: string): IconsService {
  return new IconsService(new LayoutRepository(new FsAdapter(dir)));
}

describe('IconsService', () => {
  test('[ICON1-BUS-U01] changes the pack keeping the rest of the appearance, and null goes back to the default', () => {
    const dir = folder({ 'config/appearance.yaml': 'version: 1\ntheme: nord\n' });
    expect(service(dir).execute('pixel')).toStrictEqual({
      ok: true,
      value: { theme: 'nord', icons: 'pixel' },
    });
    expect(service(dir).execute(null)).toStrictEqual({ ok: true, value: { theme: 'nord' } });
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\ntheme: nord\n',
    );
  });

  test('[ICON1-BUS-U02] a broken appearance file is the answer', () => {
    expect(
      service(folder({ 'config/appearance.yaml': 'version: 2\n' })).execute('pixel'),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
