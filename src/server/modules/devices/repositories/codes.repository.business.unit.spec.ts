import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { CodesRepository } from './codes.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-codes-'));
  dirs.push(dir);
  return dir;
}

const broken = { code: 'io', message: 'disco cheio' };

describe('CodesRepository', () => {
  test('[CODES-BUS-U01] without the file there are no codes', () => {
    expect(new CodesRepository(new FsAdapter(tempDir())).all()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[CODES-BUS-U02] replaces the whole list in pairings.json and reads it back', () => {
    const dir = tempDir();
    const codes = new CodesRepository(new FsAdapter(dir));
    const list = [{ code: 'A1B2-C3D4', until: 1000 }];
    expect(codes.replace(list)).toStrictEqual({ ok: true, value: list });
    expect(JSON.parse(readFileSync(join(dir, 'pairings.json'), 'utf8'))).toStrictEqual({
      version: 1,
      codes: list,
    });
    expect(codes.all()).toStrictEqual({ ok: true, value: list });
  });

  test('[CODES-BUS-U03] a file out of the schema is invalid-pairings', () => {
    const documents = new FsAdapter(tempDir());
    documents.writeData('pairings.json', { version: 2, codes: [] });
    expect(new CodesRepository(documents).all()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-pairings',
        message: 'pairings.json: version: Invalid input: expected 1',
      },
    });
  });

  test('[CODES-BUS-U04] passes on a failure to read or to write the file', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'pairings.json': broken });
    const codes = new CodesRepository(documents);
    expect(codes.all()).toStrictEqual({ ok: false, error: broken });
    expect(codes.replace([])).toStrictEqual({ ok: false, error: broken });
  });
});
