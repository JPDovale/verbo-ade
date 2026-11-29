import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Entry } from '../../../shared/providers/documents/documents.provider';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { PacksService } from './packs.service';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-packs-service-'));
  roots.push(dir);
  mkdirSync(join(dir, 'config'));
  mkdirSync(join(dir, 'icons'));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(dir, path), text));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const locked: AppError = { code: 'unreadable', message: 'Sem permissão para ler.' };

/** Uma pasta que não se deixa listar. */
class ClosedAdapter extends FsAdapter {
  override list(_folder: string): Result<readonly Entry[], AppError> {
    return fail(locked);
  }
}

describe('PacksService', () => {
  test('[PACK0-BUS-U01] lists the packs of icons/', () => {
    const dir = folder({ 'icons/meu.svg': '<svg/>' });
    expect(new PacksService(new LayoutRepository(new FsAdapter(dir))).execute()).toStrictEqual({
      ok: true,
      value: { packs: [{ id: 'meu', source: '<svg/>' }] },
    });
  });

  test('[PACK0-BUS-U02] a folder that cannot be listed is the answer', () => {
    expect(
      new PacksService(new LayoutRepository(new ClosedAdapter(folder()))).execute(),
    ).toStrictEqual({ ok: false, error: locked });
  });
});
