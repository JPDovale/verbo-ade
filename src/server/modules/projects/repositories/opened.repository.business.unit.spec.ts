import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { OpenedRepository } from './opened.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-opened-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('OpenedRepository', () => {
  test('[PJOPNR-BUS-U01] without the file, no project is open', () => {
    expect(new OpenedRepository(new FsAdapter(root())).all()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[PJOPNR-BUS-U02] opening keeps the order, and opening twice keeps a single entry', () => {
    const dir = root();
    const opened = new OpenedRepository(new FsAdapter(dir));
    opened.add('/home/ana/a');
    opened.add('/home/ana/b');
    expect(opened.add('/home/ana/a')).toStrictEqual({
      ok: true,
      value: ['/home/ana/a', '/home/ana/b'],
    });
    expect(readFileSync(join(dir, 'projects.yaml'), 'utf8')).toBe(
      'version: 1\nprojects:\n  - /home/ana/a\n  - /home/ana/b\n',
    );
  });

  test('[PJOPNR-BUS-U03] closing takes only that project off the list', () => {
    const opened = new OpenedRepository(new FsAdapter(root()));
    opened.add('/home/ana/a');
    opened.add('/home/ana/b');
    expect(opened.remove('/home/ana/a')).toStrictEqual({ ok: true, value: ['/home/ana/b'] });
  });

  test('[PJOPNR-BUS-U04] a file out of the format is an error, with the field that is wrong', () => {
    const dir = root();
    writeFileSync(join(dir, 'projects.yaml'), 'version: 1\nprojects:\n  - relativo\n');
    expect(new OpenedRepository(new FsAdapter(dir)).all()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-projects',
        message: 'projects.yaml: projects.0: Use o caminho absoluto da pasta do projeto.',
      },
    });
  });
});
