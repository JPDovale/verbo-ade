import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LinksRepository } from './links.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-links-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LinksRepository', () => {
  test('[CHLINK-BUS-U01] without chats.yaml no chat has an account', () => {
    const links = new LinksRepository(new FsAdapter(root()));
    expect(links.all()).toStrictEqual({ ok: true, value: {} });
    expect(links.find('a')).toStrictEqual({ ok: true, value: null });
  });

  test('[CHLINK-BUS-U02] links a chat to an account, replaces it and unlinks it', () => {
    const dir = root();
    const links = new LinksRepository(new FsAdapter(dir));
    expect(links.link('a', 'claude-pessoal')).toStrictEqual({
      ok: true,
      value: { a: 'claude-pessoal' },
    });
    links.link('b', 'codex-trabalho');
    expect(links.link('a', 'claude-outra')).toStrictEqual({
      ok: true,
      value: { b: 'codex-trabalho', a: 'claude-outra' },
    });
    expect(links.find('a')).toStrictEqual({ ok: true, value: 'claude-outra' });
    expect(links.link('b', null)).toStrictEqual({ ok: true, value: { a: 'claude-outra' } });
    expect(readFileSync(join(dir, 'chats.yaml'), 'utf8')).toBe(
      'version: 1\nchats:\n  a: claude-outra\n',
    );
  });

  test('[CHLINK-BUS-U03] a chats.yaml outside the schema is invalid', () => {
    const dir = root();
    writeFileSync(join(dir, 'chats.yaml'), 'version: 0\nchats: {}\n');
    const links = new LinksRepository(new FsAdapter(dir));
    const invalid = {
      ok: false,
      error: { code: 'invalid-links', message: 'chats.yaml: version: Invalid input: expected 1' },
    };
    expect(links.all()).toStrictEqual(invalid);
    expect(links.find('a')).toStrictEqual(invalid);
    expect(links.link('a', 'x')).toStrictEqual(invalid);
  });

  test('[CHLINK-BUS-U04] a failure reading or writing the file comes back as it is', () => {
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const unreadable = new LinksRepository(
      new FaultyMock(new FsAdapter(root()), { 'chats.yaml': broken }),
    );
    expect(unreadable.all()).toStrictEqual({ ok: false, error: broken });
    expect(unreadable.link('a', 'x')).toStrictEqual({ ok: false, error: broken });
  });

  test('[CHLINK-BUS-U05] each write keeps chats.yaml.bak, which is read when chats.yaml breaks', () => {
    const dir = root();
    const links = new LinksRepository(new FsAdapter(dir));
    links.link('a', 'claude-pessoal');
    expect(readFileSync(join(dir, 'chats.yaml.bak'), 'utf8')).toBe(
      'version: 1\nchats:\n  a: claude-pessoal\n',
    );
    writeFileSync(join(dir, 'chats.yaml'), 'version: 1\nchats: [cortad');
    expect(links.all()).toStrictEqual({ ok: true, value: { a: 'claude-pessoal' } });
    expect(links.link('b', 'codex')).toStrictEqual({
      ok: true,
      value: { a: 'claude-pessoal', b: 'codex' },
    });
    expect(readFileSync(join(dir, 'chats.yaml'), 'utf8')).toBe(
      'version: 1\nchats:\n  a: claude-pessoal\n  b: codex\n',
    );
  });
});
