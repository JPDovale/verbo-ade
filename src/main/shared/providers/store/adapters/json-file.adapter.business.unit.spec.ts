import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { JsonFileAdapter } from './json-file.adapter';

const roots: string[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-store-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

describe('JsonFileAdapter', () => {
  test('[JSONFI-BUS-U01] writes the whole file as indented JSON, creating the folder', () => {
    const folder = join(tempFolder(), 'data');
    const store = new JsonFileAdapter(folder);
    expect(store.write('servers.json', { version: 1, list: ['a'] })).toStrictEqual({
      ok: true,
      value: 'servers.json',
    });
    expect(readFileSync(join(folder, 'servers.json'), 'utf8')).toBe(
      '{\n  "version": 1,\n  "list": [\n    "a"\n  ]\n}\n',
    );
    expect(existsSync(join(folder, 'servers.json.tmp'))).toBe(false);
  });

  test('[JSONFI-BUS-U02] only the owner can read or write the file', () => {
    const folder = tempFolder();
    new JsonFileAdapter(folder).write('servers.json', {});
    expect(statSync(join(folder, 'servers.json')).mode & 0o777).toBe(0o600);
  });

  test('[JSONFI-BUS-U03] reads back what was written, and a rewrite replaces it', () => {
    const store = new JsonFileAdapter(tempFolder());
    store.write('my-file.json', { a: 1 });
    store.write('my-file.json', { b: [true, null] });
    expect(store.read('my-file.json')).toStrictEqual({ ok: true, value: { b: [true, null] } });
  });

  test('[JSONFI-BUS-U04] a file that does not exist is not-found', () => {
    expect(new JsonFileAdapter(tempFolder()).read('servers.json')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há servers.json.' },
    });
  });

  test('[JSONFI-BUS-U05] a file that is not JSON is invalid-json', () => {
    const folder = tempFolder();
    writeFileSync(join(folder, 'servers.json'), '{nope');
    expect(new JsonFileAdapter(folder).read('servers.json')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-json',
        message:
          "servers.json: SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)",
      },
    });
  });

  test('[JSONFI-BUS-U06] refuses a name that is not a kebab-case .json file in both operations', () => {
    const root = tempFolder();
    const store = new JsonFileAdapter(join(root, 'data'));
    expect(store.write('../x.json', {})).toStrictEqual({
      ok: false,
      error: { code: 'invalid-name', message: '"../x.json" não é um arquivo da interface.' },
    });
    expect(store.read('servers.txt')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-name', message: '"servers.txt" não é um arquivo da interface.' },
    });
    expect(
      ['Servers.json', 'a_b.json', '.json', 'a--b.json'].map((name) => store.write(name, {}).ok),
    ).toStrictEqual([false, false, false, false]);
    expect(existsSync(join(root, 'x.json'))).toBe(false);
  });
});
