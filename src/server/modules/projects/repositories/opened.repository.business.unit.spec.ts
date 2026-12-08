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

  test('[PJOPNR-BUS-U05] where each repository of a context is cloned stays beside the open projects, and opening or closing keeps it', () => {
    const dir = root();
    const opened = new OpenedRepository(new FsAdapter(dir));
    opened.add('/home/ana/loja');
    expect(opened.clone('github.com/ana/api', '/home/ana/api')).toStrictEqual({
      ok: true,
      value: { 'github.com/ana/api': '/home/ana/api' },
    });
    opened.add('/home/ana/web');
    opened.remove('/home/ana/web');
    expect(opened.clones()).toStrictEqual({
      ok: true,
      value: { 'github.com/ana/api': '/home/ana/api' },
    });
    expect(readFileSync(join(dir, 'projects.yaml'), 'utf8')).toBe(
      'version: 1\nprojects:\n  - /home/ana/loja\nclones:\n  github.com/ana/api: /home/ana/api\n',
    );
  });

  test('[PJOPNR-BUS-U06] replacing a project keeps its place in the list, and the new one leaves where it was', () => {
    const opened = new OpenedRepository(new FsAdapter(root()));
    ['/home/ana/a', '/home/ana/b', '/home/ana/c'].forEach((path) => opened.add(path));
    expect(opened.replace('/home/ana/a', '/home/ana/c')).toStrictEqual({
      ok: true,
      value: ['/home/ana/c', '/home/ana/b'],
    });
    expect(new OpenedRepository(new FsAdapter(root())).clones()).toStrictEqual({
      ok: true,
      value: {},
    });
  });
});
