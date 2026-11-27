import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from './registry.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-registry-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CONNECTIONS = [
  'version: 1',
  'connections:',
  '  - id: work',
  '    provider: claude-code',
  '    label: Trabalho',
  '    auth: subscription',
  '  - id: home',
  '    provider: codex',
  '    label: Casa',
  '    auth: api-key',
  '',
].join('\n');

const work: Connection = {
  id: 'work',
  provider: 'claude-code',
  label: 'Trabalho',
  auth: 'subscription',
};
const home: Connection = { id: 'home', provider: 'codex', label: 'Casa', auth: 'api-key' };
const lab: Connection = { id: 'lab', provider: 'codex', label: 'Lab', auth: 'subscription' };

function registry(text: string): { dir: string; repository: RegistryRepository } {
  const dir = root();
  writeFileSync(join(dir, 'connections.yaml'), text);
  return { dir, repository: new RegistryRepository(new FsAdapter(dir)) };
}

function saved(dir: string): string {
  return readFileSync(join(dir, 'connections.yaml'), 'utf8');
}

const refused: AppError = { code: 'read-only', message: 'Pasta só de leitura.' };

/** Uma pasta em que nada se escreve. */
class ReadOnlyAdapter extends FsAdapter {
  override writeData(_path: string): Result<string, AppError> {
    return fail(refused);
  }
}

/** Uma pasta que mostra o arquivo na primeira leitura e o perde na segunda. */
class VanishingAdapter extends FsAdapter {
  private readonly answers: Result<unknown, AppError>[] = [];

  constructor(folder: string) {
    super(folder);
    this.answers.push(super.readData('connections.yaml'), fail(refused));
  }

  override readData(_path: string): Result<unknown, AppError> {
    return this.answers.shift() ?? fail(refused);
  }
}

describe('RegistryRepository', () => {
  test('[CNREGR-BUS-U01] lists the connections of the file', () => {
    expect(registry(CONNECTIONS).repository.list()).toStrictEqual({
      ok: true,
      value: [work, home],
    });
  });

  test('[CNREGR-BUS-U02] without the file there is no connection', () => {
    expect(new RegistryRepository(new FsAdapter(root())).list()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[CNREGR-BUS-U03] a file that is not YAML fails as it is', () => {
    expect(registry('connections: [').repository.list()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'connections.yaml não é um yaml válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 1, column 15:\n\nconnections: [\n              ^\n',
      },
    });
  });

  test('[CNREGR-BUS-U04] a file outside the schema names every problem', () => {
    expect(
      registry('version: 2\nconnections:\n  - id: Work\n    provider: gemini\n').repository.list(),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-connections',
        message:
          'connections.yaml: version: Invalid input: expected 1; connections.0.id: Use kebab-case: letras minúsculas, dígitos e hífens.; connections.0.provider: Invalid option: expected one of "claude-code"|"codex"; connections.0.label: Invalid input: expected string, received undefined; connections.0.auth: Invalid option: expected one of "subscription"|"api-key"',
      },
    });
  });

  test('[CNREGR-BUS-U05] finds a connection by its id', () => {
    expect(registry(CONNECTIONS).repository.find('home')).toStrictEqual({ ok: true, value: home });
  });

  test('[CNREGR-BUS-U06] a connection that does not exist is not found', () => {
    expect(registry(CONNECTIONS).repository.find('lab')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "lab".' },
    });
  });

  test('[CNREGR-BUS-U07] nothing is found in an invalid file', () => {
    expect(registry('version: 1\n').repository.find('work')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-connections',
        message: 'connections.yaml: connections: Invalid input: expected array, received undefined',
      },
    });
  });

  test('[CNREGR-BUS-U08] adds a connection at the end of the file', () => {
    const { dir, repository } = registry(CONNECTIONS);
    expect(repository.add(lab)).toStrictEqual({ ok: true, value: lab });
    expect(repository.list()).toStrictEqual({ ok: true, value: [work, home, lab] });
    expect(saved(dir)).toBe(
      `${CONNECTIONS}  - id: lab\n    provider: codex\n    label: Lab\n    auth: subscription\n`,
    );
  });

  test('[CNREGR-BUS-U09] the first connection creates the file', () => {
    const dir = root();
    const repository = new RegistryRepository(new FsAdapter(dir));
    expect(repository.add(work)).toStrictEqual({ ok: true, value: work });
    expect(saved(dir)).toBe(
      'version: 1\nconnections:\n  - id: work\n    provider: claude-code\n    label: Trabalho\n    auth: subscription\n',
    );
  });

  test('[CNREGR-BUS-U10] refuses a second connection with the same id', () => {
    const { dir, repository } = registry(CONNECTIONS);
    expect(repository.add({ ...lab, id: 'home' })).toStrictEqual({
      ok: false,
      error: { code: 'already-exists', message: 'Já existe uma conta "home".' },
    });
    expect(saved(dir)).toBe(CONNECTIONS);
  });

  test('[CNREGR-BUS-U11] adds nothing to an invalid file', () => {
    const { dir, repository } = registry('version: 1\nconnections: none\n');
    expect(repository.add(lab)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-connections',
        message: 'connections.yaml: connections: Invalid input: expected array, received string',
      },
    });
    expect(saved(dir)).toBe('version: 1\nconnections: none\n');
  });

  test('[CNREGR-BUS-U12] an addition the disk refuses fails the same way', () => {
    expect(new RegistryRepository(new ReadOnlyAdapter(root())).add(lab)).toStrictEqual({
      ok: false,
      error: refused,
    });
  });

  test('[CNREGR-BUS-U13] removes a connection and answers what it was', () => {
    const { dir, repository } = registry(CONNECTIONS);
    expect(repository.remove('work')).toStrictEqual({ ok: true, value: work });
    expect(saved(dir)).toBe(
      'version: 1\nconnections:\n  - id: home\n    provider: codex\n    label: Casa\n    auth: api-key\n',
    );
  });

  test('[CNREGR-BUS-U14] removing a connection that does not exist changes nothing', () => {
    const { dir, repository } = registry(CONNECTIONS);
    expect(repository.remove('lab')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "lab".' },
    });
    expect(saved(dir)).toBe(CONNECTIONS);
  });

  test('[CNREGR-BUS-U15] a removal the disk refuses fails the same way', () => {
    const dir = root();
    writeFileSync(join(dir, 'connections.yaml'), CONNECTIONS);
    expect(new RegistryRepository(new ReadOnlyAdapter(dir)).remove('home')).toStrictEqual({
      ok: false,
      error: refused,
    });
  });

  test('[CNREGR-BUS-U16] a file that vanishes in the middle of a removal fails it', () => {
    const dir = root();
    writeFileSync(join(dir, 'connections.yaml'), CONNECTIONS);
    expect(new RegistryRepository(new VanishingAdapter(dir)).remove('home')).toStrictEqual({
      ok: false,
      error: refused,
    });
    expect(saved(dir)).toBe(CONNECTIONS);
  });

  test('[CNREGR-BUS-U17] renames a connection in its place; an unknown one changes nothing', () => {
    const { dir, repository } = registry(CONNECTIONS);
    expect(repository.relabel('work', 'ana@exemplo.com')).toStrictEqual({
      ok: true,
      value: { ...work, label: 'ana@exemplo.com' },
    });
    expect(saved(dir)).toBe(CONNECTIONS.replace('label: Trabalho', 'label: ana@exemplo.com'));
    expect(repository.relabel('lab', 'x@y.z')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "lab".' },
    });
  });
});
