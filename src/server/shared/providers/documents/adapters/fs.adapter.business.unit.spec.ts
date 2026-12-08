import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from './fs.adapter';

const roots: string[] = [];

/** Uma raiz nova numa pasta temporária, com os arquivos dados (caminho relativo → texto). */
function rootWith(files: Readonly<Record<string, string>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-fs-'));
  roots.push(root);
  Object.entries(files).forEach(([path, text]) => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  });
  return root;
}

function missing(path: string): unknown {
  return { ok: false, error: { code: 'not-found', message: `${path} não existe.` } };
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

describe('FsAdapter', () => {
  test('[FSADP-BUS-U01] refuses a path that climbs out of the root', () => {
    const root = rootWith({ 'a.yaml': 'a: 1\n' });
    const documents = new FsAdapter(join(root, 'inner'));
    const refusal = {
      ok: false,
      error: { code: 'outside-root', message: `../a.yaml está fora da pasta ${root}/inner.` },
    };
    expect(documents.readData('../a.yaml')).toStrictEqual(refusal);
    expect(documents.writeData('../a.yaml', { a: 2 })).toStrictEqual(refusal);
    expect(documents.remove('../a.yaml')).toStrictEqual(refusal);
    expect(readFileSync(join(root, 'a.yaml'), 'utf8')).toBe('a: 1\n');
  });

  test('[FSADP-BUS-U02] refuses an absolute path, even one inside the root', () => {
    const root = rootWith({ 'a.yaml': 'a: 1\n' });
    const path = join(root, 'a.yaml');
    expect(new FsAdapter(root).readData(path)).toStrictEqual({
      ok: false,
      error: { code: 'outside-root', message: `${path} está fora da pasta ${root}.` },
    });
  });

  test('[FSADP-BUS-U03] every operation refuses a folder outside the root', () => {
    const root = rootWith();
    const documents = new FsAdapter(join(root, 'inner'));
    const refusal = {
      ok: false,
      error: { code: 'outside-root', message: `../x está fora da pasta ${root}/inner.` },
    };
    expect(documents.list('../x')).toStrictEqual(refusal);
    expect(documents.prepare('../x')).toStrictEqual(refusal);
    expect(documents.readMarkdown('../x')).toStrictEqual(refusal);
    expect(documents.writeMarkdown('../x', { data: {}, body: '' })).toStrictEqual(refusal);
    expect(existsSync(join(root, 'x'))).toBe(false);
  });

  test('[FSADP-BUS-U04] reading a file that does not exist is not-found', () => {
    const documents = new FsAdapter(rootWith());
    expect(documents.readData('agents/x.yaml')).toStrictEqual(missing('agents/x.yaml'));
    expect(documents.readMarkdown('x.md')).toStrictEqual(missing('x.md'));
  });

  test('[FSADP-BUS-U05] reads YAML from .yaml and .yml files', () => {
    const documents = new FsAdapter(
      rootWith({ 'a.yaml': 'name: Revisor\ntags:\n  - a\n', 'b/c.yml': '- 1\n- two\n' }),
    );
    expect(documents.readData('a.yaml')).toStrictEqual({
      ok: true,
      value: { name: 'Revisor', tags: ['a'] },
    });
    expect(documents.readData('b/c.yml')).toStrictEqual({ ok: true, value: [1, 'two'] });
  });

  test('[FSADP-BUS-U06] reads a .json file as JSON (the last repeated key wins)', () => {
    const documents = new FsAdapter(rootWith({ 'a.json': '{"a":1,"a":2}' }));
    expect(documents.readData('a.json')).toStrictEqual({ ok: true, value: { a: 2 } });
  });

  test('[FSADP-BUS-U07] a file that does not parse is invalid-format', () => {
    const documents = new FsAdapter(rootWith({ 'a.json': '{"a": 1,}', 'b.yaml': 'a: b: c' }));
    expect(documents.readData('a.json')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'a.json não é um json válido: Expected double-quoted property name in JSON at position 8 (line 1 column 9)',
      },
    });
    expect(documents.readData('b.yaml')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'b.yaml não é um yaml válido: Nested mappings are not allowed in compact mappings at line 1, column 4:\n\na: b: c\n   ^\n',
      },
    });
  });

  test('[FSADP-BUS-U08] writes YAML or indented JSON, creating the folders above', () => {
    const root = rootWith();
    const documents = new FsAdapter(root);
    const data = { name: 'Revisor', tags: ['a', 'b'] };
    expect(documents.writeData('x/y/a.yaml', data)).toStrictEqual({
      ok: true,
      value: 'x/y/a.yaml',
    });
    expect(documents.writeData('x/b.json', data)).toStrictEqual({ ok: true, value: 'x/b.json' });
    expect(readFileSync(join(root, 'x/y/a.yaml'), 'utf8')).toBe(
      'name: Revisor\ntags:\n  - a\n  - b\n',
    );
    expect(readFileSync(join(root, 'x/b.json'), 'utf8')).toBe(
      '{\n  "name": "Revisor",\n  "tags": [\n    "a",\n    "b"\n  ]\n}\n',
    );
  });

  test('[FSADP-BUS-U09] reads the frontmatter and the body after the blank line', () => {
    const documents = new FsAdapter(
      rootWith({ 'a.md': '---\nname: Revisor\n---\n\n# Revisor\n\n---\n\nfim\n' }),
    );
    expect(documents.readMarkdown('a.md')).toStrictEqual({
      ok: true,
      value: { data: { name: 'Revisor' }, body: '# Revisor\n\n---\n\nfim\n' },
    });
  });

  test('[FSADP-BUS-U10] reads a markdown with CRLF line ends', () => {
    const documents = new FsAdapter(rootWith({ 'a.md': '---\r\nname: X\r\n---\r\n\r\nCorpo\r\n' }));
    expect(documents.readMarkdown('a.md')).toStrictEqual({
      ok: true,
      value: { data: { name: 'X' }, body: 'Corpo\r\n' },
    });
  });

  test('[FSADP-BUS-U11] a body right after the frontmatter keeps all its lines', () => {
    const documents = new FsAdapter(
      rootWith({ 'a.md': '---\nname: X\n---\nlinha 1\nlinha 2', 'b.md': '---\nname: Y\n---' }),
    );
    expect(documents.readMarkdown('a.md')).toStrictEqual({
      ok: true,
      value: { data: { name: 'X' }, body: 'linha 1\nlinha 2' },
    });
    expect(documents.readMarkdown('b.md')).toStrictEqual({
      ok: true,
      value: { data: { name: 'Y' }, body: '' },
    });
  });

  test('[FSADP-BUS-U12] a markdown that does not start with a frontmatter is invalid-format', () => {
    const documents = new FsAdapter(
      rootWith({ 'a.md': '# Só corpo\n', 'b.md': 'x\n---\nname: X\n---\ncorpo' }),
    );
    expect(documents.readMarkdown('a.md')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-format', message: 'a.md não começa com um frontmatter (---).' },
    });
    expect(documents.readMarkdown('b.md')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-format', message: 'b.md não começa com um frontmatter (---).' },
    });
  });

  test('[FSADP-BUS-U13] a frontmatter that is not YAML is invalid-format', () => {
    const documents = new FsAdapter(rootWith({ 'a.md': '---\na: b: c\n---\ncorpo' }));
    expect(documents.readMarkdown('a.md')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'O frontmatter de a.md não é YAML válido: Nested mappings are not allowed in compact mappings at line 1, column 4:\n\na: b: c\n   ^\n',
      },
    });
  });

  test('[FSADP-BUS-U14] writes the frontmatter, a blank line and the body', () => {
    const root = rootWith();
    const documents = new FsAdapter(root);
    expect(
      documents.writeMarkdown('agents/a.md', { data: { name: 'Revisor' }, body: '# Revisor\n' }),
    ).toStrictEqual({ ok: true, value: 'agents/a.md' });
    expect(readFileSync(join(root, 'agents/a.md'), 'utf8')).toBe(
      '---\nname: Revisor\n---\n\n# Revisor\n',
    );
    expect(documents.readMarkdown('agents/a.md')).toStrictEqual({
      ok: true,
      value: { data: { name: 'Revisor' }, body: '# Revisor\n' },
    });
  });

  test('[FSADP-BUS-U15] a folder that does not exist has no entries', () => {
    expect(new FsAdapter(rootWith()).list('agents')).toStrictEqual({ ok: true, value: [] });
  });

  test('[FSADP-BUS-U16] lists files and folders, sorted by name', () => {
    const root = rootWith({
      'agents/Zeta.md': '',
      'agents/beta/x.md': '',
      'agents/Alfa.yaml': '',
      'agents/gama/y.md': '',
      'agents/delta.md': '',
      'agents/épsilon.md': '',
    });
    expect(new FsAdapter(root).list('agents')).toStrictEqual({
      ok: true,
      value: [
        { name: 'Alfa.yaml', kind: 'file' },
        { name: 'beta', kind: 'folder' },
        { name: 'delta.md', kind: 'file' },
        { name: 'épsilon.md', kind: 'file' },
        { name: 'gama', kind: 'folder' },
        { name: 'Zeta.md', kind: 'file' },
      ],
    });
  });

  test('[FSADP-BUS-U17] removes a file or a whole folder, and nothing when it does not exist', () => {
    const root = rootWith({ 'a.yaml': 'a: 1\n', 'agents/x/y.md': '', 'keep.md': '' });
    const documents = new FsAdapter(root);
    expect(documents.remove('a.yaml')).toStrictEqual({ ok: true, value: 'a.yaml' });
    expect(documents.remove('agents')).toStrictEqual({ ok: true, value: 'agents' });
    expect(documents.remove('missing/z.md')).toStrictEqual({ ok: true, value: 'missing/z.md' });
    expect(new FsAdapter(root).list('.')).toStrictEqual({
      ok: true,
      value: [{ name: 'keep.md', kind: 'file' }],
    });
  });

  test('[FSADP-BUS-U18] prepares a folder with the ones above and returns its absolute path', () => {
    const root = rootWith();
    const documents = new FsAdapter(root);
    expect(documents.prepare('accounts/main/home')).toStrictEqual({
      ok: true,
      value: join(root, 'accounts/main/home'),
    });
    expect(documents.list('accounts/main')).toStrictEqual({
      ok: true,
      value: [{ name: 'home', kind: 'folder' }],
    });
    expect(documents.prepare('accounts/main/home')).toStrictEqual({
      ok: true,
      value: join(root, 'accounts/main/home'),
    });
  });

  test('[FSADP-BUS-U19] a disk error is a failure, not an exception', () => {
    const root = rootWith({ 'file.txt': 'x', 'folder/inside.yaml': 'a: 1\n' });
    const documents = new FsAdapter(root);
    const notFolder = `ENOTDIR: not a directory, scandir '${join(root, 'file.txt')}'`;
    expect(documents.list('file.txt')).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: `file.txt: ${notFolder}` },
    });
    expect(documents.readData('folder')).toStrictEqual({
      ok: false,
      error: {
        code: 'io-failed',
        message: `folder: EISDIR: illegal operation on a directory, read`,
      },
    });
    expect(documents.writeData('file.txt/x.yaml', { a: 1 }).ok).toBe(false);
    expect(documents.prepare('file.txt/sub').ok).toBe(false);
  });

  test('[FSADP-BUS-U20] a folder the system refuses to change fails the removal', () => {
    const root = rootWith({ 'locked/a.yaml': 'a: 1\n' });
    chmodSync(join(root, 'locked'), 0o500);
    const removed = new FsAdapter(root).remove('locked/a.yaml');
    chmodSync(join(root, 'locked'), 0o700);
    expect(removed).toStrictEqual({
      ok: false,
      error: {
        code: 'io-failed',
        message: `locked/a.yaml: EACCES, Permission denied: ${join(root, 'locked/a.yaml')} '${join(root, 'locked/a.yaml')}'`,
      },
    });
  });

  test('[FSADP-BUS-U21] writes and reads plain text, creating the folders above', () => {
    const root = rootWith();
    const documents = new FsAdapter(root);
    expect(documents.writeText('a/b/notes.txt', 'olá\n')).toStrictEqual({
      ok: true,
      value: 'a/b/notes.txt',
    });
    expect(documents.readText('a/b/notes.txt')).toStrictEqual({ ok: true, value: 'olá\n' });
    expect(documents.readText('nope.txt')).toStrictEqual(missing('nope.txt'));
  });

  test('[FSADP-BUS-U22] appends to the end without rewriting, creating the file when missing', () => {
    const root = rootWith({ 'log.jsonl': '{"a":1}\n' });
    const documents = new FsAdapter(root);
    expect(documents.appendText('log.jsonl', '{"b":2}\n')).toStrictEqual({
      ok: true,
      value: 'log.jsonl',
    });
    expect(documents.appendText('new/log.jsonl', 'x\n').ok).toBe(true);
    expect(readFileSync(join(root, 'log.jsonl'), 'utf8')).toBe('{"a":1}\n{"b":2}\n');
    expect(readFileSync(join(root, 'new/log.jsonl'), 'utf8')).toBe('x\n');
  });

  test('[FSADP-BUS-U23] writes and reads bytes as base64', () => {
    const root = rootWith();
    const documents = new FsAdapter(root);
    expect(documents.writeBytes('img/a.png', 'iVBORw0K')).toStrictEqual({
      ok: true,
      value: 'img/a.png',
    });
    expect([...readFileSync(join(root, 'img/a.png'))]).toStrictEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a,
    ]);
    expect(documents.readBytes('img/a.png')).toStrictEqual({ ok: true, value: 'iVBORw0K' });
    expect(documents.readBytes('img/b.png')).toStrictEqual(missing('img/b.png'));
  });

  test('[FSADP-BUS-U24] the new writes refuse a path out of the root', () => {
    const documents = new FsAdapter(rootWith());
    expect(documents.appendText('../x.txt', 'x').ok).toBe(false);
    expect(documents.writeBytes('../x.png', 'AA==').ok).toBe(false);
    expect(documents.readBytes('../x.png').ok).toBe(false);
  });

  test('[FSADP-BUS-U25] a whole write replaces the file at once: no temporary is left, and the permissions stay', () => {
    const root = rootWith({ 'run.sh': 'echo 1\n' });
    chmodSync(join(root, 'run.sh'), 0o755);
    const documents = new FsAdapter(root);
    expect(documents.writeText('run.sh', 'echo 2\n')).toStrictEqual({ ok: true, value: 'run.sh' });
    expect(documents.writeBytes('img.png', Buffer.from('png').toString('base64')).ok).toBe(true);
    expect(documents.writeData('a.yaml', { a: 1 }).ok).toBe(true);
    expect(readFileSync(join(root, 'run.sh'), 'utf8')).toBe('echo 2\n');
    expect(statSync(join(root, 'run.sh')).mode & 0o777).toBe(0o755);
    expect(readdirSync(root).toSorted()).toStrictEqual(['a.yaml', 'img.png', 'run.sh']);
  });

  test('[FSADP-BUS-U26] with a backup, the same write goes to <file>.bak; without it, no copy', () => {
    const root = rootWith();
    const documents = new FsAdapter(root);
    expect(documents.writeData('chats.yaml', { version: 1 }, true)).toStrictEqual({
      ok: true,
      value: 'chats.yaml',
    });
    expect(documents.writeMarkdown('c/chat.md', { data: { a: 1 }, body: 'x' }, true).ok).toBe(true);
    documents.writeData('plain.yaml', { a: 1 });
    expect(readFileSync(join(root, 'chats.yaml.bak'), 'utf8')).toBe('version: 1\n');
    expect(readFileSync(join(root, 'c/chat.md.bak'), 'utf8')).toBe('---\na: 1\n---\n\nx');
    expect(existsSync(join(root, 'plain.yaml.bak'))).toBe(false);
  });

  test('[FSADP-BUS-U27] a line appended after a cut last line starts on a line of its own', () => {
    const root = rootWith({ 'log.jsonl': '{"a":1}\n{"b":' });
    const documents = new FsAdapter(root);
    expect(documents.appendLine('log.jsonl', '{"c":3}')).toStrictEqual({
      ok: true,
      value: 'log.jsonl',
    });
    documents.appendLine('log.jsonl', '{"d":4}');
    documents.appendLine('new/log.jsonl', '{"e":5}');
    expect(readFileSync(join(root, 'log.jsonl'), 'utf8')).toBe(
      '{"a":1}\n{"b":\n{"c":3}\n{"d":4}\n',
    );
    expect(readFileSync(join(root, 'new/log.jsonl'), 'utf8')).toBe('{"e":5}\n');
  });

  test('[FSADP-BUS-U28] the tail is the whole lines of the last bytes, and says when it is the whole file', () => {
    const root = rootWith({ 'log.jsonl': 'um\ndois\ntrês\n' });
    const documents = new FsAdapter(root);
    expect(documents.readTail('log.jsonl', 8)).toStrictEqual({
      ok: true,
      value: { text: 'três\n', whole: false },
    });
    expect(documents.readTail('log.jsonl', 100)).toStrictEqual({
      ok: true,
      value: { text: 'um\ndois\ntrês\n', whole: true },
    });
    expect(documents.readTail('none.jsonl', 8)).toStrictEqual(missing('none.jsonl'));
  });

  test('[FSADP-BUS-U29] quarantine moves a file or a folder aside, with the time in its name', () => {
    const root = rootWith({ 'tests/t1/run.yaml': 'x', 'pending/a.json': '{' });
    const documents = new FsAdapter(root);
    const file = documents.quarantine('pending/a.json');
    const folder = documents.quarantine('tests/t1');
    expect(file.ok && file.value.startsWith('quarantine/pending/a.json.')).toBe(true);
    expect(folder.ok && folder.value.startsWith('quarantine/tests/t1.')).toBe(true);
    expect(existsSync(join(root, 'pending/a.json'))).toBe(false);
    expect(readdirSync(join(root, 'quarantine/tests')).length).toBe(1);
    expect(documents.quarantine('none.json')).toStrictEqual(missing('none.json'));
  });

  test('[FSADP-BUS-U30] the revision changes with the content, and there is none without the file', () => {
    const root = rootWith({ 'a.md': 'um' });
    const documents = new FsAdapter(root);
    const first = documents.revision('a.md');
    expect(documents.revision('a.md')).toStrictEqual(first);
    documents.writeText('a.md', 'dois');
    expect(documents.revision('a.md')).not.toStrictEqual(first);
    expect(documents.revision('b.md')).toStrictEqual({ ok: true, value: null });
  });

  test('[FSADP-BUS-U31] copy keeps modes, links and empty folders, and never writes over what exists', () => {
    const root = rootWith({ 'de/run.sh': 'echo ok\n', 'de/a.md': 'a' });
    chmodSync(join(root, 'de/run.sh'), 0o755);
    mkdirSync(join(root, 'de/vazia'));
    symlinkSync('run.sh', join(root, 'de/atalho'));
    const documents = new FsAdapter(root);
    expect(documents.copy('de', 'para/de')).toStrictEqual({ ok: true, value: 'para/de' });
    expect(statSync(join(root, 'para/de/run.sh')).mode & 0o777).toBe(0o755);
    expect(readlinkSync(join(root, 'para/de/atalho'))).toBe('run.sh');
    expect(readdirSync(join(root, 'para/de/vazia'))).toStrictEqual([]);
    expect(readFileSync(join(root, 'de/a.md'), 'utf8')).toBe('a');
    expect(documents.copy('de', 'para/de')).toStrictEqual({
      ok: false,
      error: { code: 'exists', message: 'para/de já existe: a cópia não passa por cima.' },
    });
  });
});
