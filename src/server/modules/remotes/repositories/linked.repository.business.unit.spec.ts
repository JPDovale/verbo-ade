import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { ReadOnlyMock } from '../../../shared/providers/documents/mocks/read-only.mock';
import { LinkedRepository } from './linked.repository';

const roots: string[] = [];

/** Uma pasta privada vazia. */
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-linked-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A pasta privada com o `remotes.yaml` dado. */
function written(text: string): string {
  const dir = folder();
  writeFileSync(join(dir, 'remotes.yaml'), text);
  return dir;
}

const HOMELAB = { id: 'homelab', name: 'Homelab', host: 'homelab.local', user: 'ana', port: 2222 };
const BUILD = { id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null };

const FILE = [
  'version: 1',
  'remotes:',
  '  - id: homelab',
  '    name: Homelab',
  '    host: homelab.local',
  '    user: ana',
  '    port: 2222',
  '  - id: build',
  '    name: Build',
  '    host: 10.0.0.7',
  '    user: null',
  '    port: null',
  '',
].join('\n');

describe('LinkedRepository', () => {
  test('[LINKED-BUS-U01] without the file, no machine is linked', () => {
    expect(new LinkedRepository(new FsAdapter(folder())).all()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[LINKED-BUS-U02] reads the machines of a valid file, in the order they were linked', () => {
    expect(new LinkedRepository(new FsAdapter(written(FILE))).all()).toStrictEqual({
      ok: true,
      value: [HOMELAB, BUILD],
    });
  });

  test('[LINKED-BUS-U03] writes the whole list, each machine with the fields in the same order, and reads it back', () => {
    const dir = folder();
    const linked = new LinkedRepository(new FsAdapter(dir));
    const shuffled = { port: null, user: null, host: '10.0.0.7', name: 'Build', id: 'build' };
    expect(linked.write([HOMELAB, shuffled])).toStrictEqual({ ok: true, value: [HOMELAB, BUILD] });
    expect(readFileSync(join(dir, 'remotes.yaml'), 'utf8')).toBe(FILE);
    expect(linked.all()).toStrictEqual({ ok: true, value: [HOMELAB, BUILD] });
  });

  test('[LINKED-BUS-U04] a file with a machine that is not valid is an error, not an empty list', () => {
    const dir = written(
      'version: 1\nremotes:\n  - id: Build Machine\n    name: Build\n    host: -oProxyCommand=x\n    user: null\n    port: null\n',
    );
    expect(new LinkedRepository(new FsAdapter(dir)).all()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-remotes',
        message:
          'remotes.yaml: remotes.0.id: Use kebab-case: letras minúsculas, dígitos e hífens.; remotes.0.host: Use o nome, o IP ou o apelido do ssh da máquina.',
      },
    });
  });

  test('[LINKED-BUS-U05] a file that is not valid YAML is the error of the documents', () => {
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), {
        'remotes.yaml': { code: 'invalid-format', message: 'remotes.yaml não é um yaml válido.' },
      }),
    );
    expect(linked.all()).toStrictEqual({
      ok: false,
      error: { code: 'invalid-format', message: 'remotes.yaml não é um yaml válido.' },
    });
  });

  test('[LINKED-BUS-U06] a file of a newer version is read, without the field this one does not know', () => {
    const dir = written(
      'version: 2\nfuture: true\nremotes:\n  - id: build\n    name: Build\n    host: 10.0.0.7\n    user: null\n    port: null\n    jump: bastion\n',
    );
    expect(new LinkedRepository(new FsAdapter(dir)).all()).toStrictEqual({
      ok: true,
      value: [BUILD],
    });
  });

  test('[LINKED-BUS-U07] a read the documents refuse comes back as the error', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), { 'remotes.yaml': error }),
    );
    expect(linked.all()).toStrictEqual({ ok: false, error });
  });

  test('[LINKED-BUS-U08] a write the documents refuse comes back as the error, and the file stays', () => {
    const dir = written(FILE);
    const error = { code: 'io-failed', message: 'disco cheio' };
    const linked = new LinkedRepository(new ReadOnlyMock(new FsAdapter(dir), error));
    expect(linked.write([BUILD])).toStrictEqual({ ok: false, error });
    expect(linked.all()).toStrictEqual({ ok: true, value: [HOMELAB, BUILD] });
  });
});
