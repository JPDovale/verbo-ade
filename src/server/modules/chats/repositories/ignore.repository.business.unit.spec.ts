import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { IgnoreRepository } from './ignore.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-ignore-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const OUTPUTS =
  '# Verbo ADE: a saída dos comandos dos chats fica só nesta máquina\nchats/*/outputs/\n';
const LOGS =
  '# Verbo ADE: a saída das execuções de testes fica só nesta máquina\ntests/*/output.log\n';
const SCREENS =
  '# Verbo ADE: a mesma saída com as cores, também só nesta máquina\ntests/*/output.ansi\n';
const BACKUPS =
  '# Verbo ADE: as cópias de segurança dos arquivos (a última gravação boa) ficam só aqui\n*.bak\n';
const CONTEXT =
  '# Verbo ADE: o uso da janela de contexto ao vivo de cada chat fica só aqui\ncontext.json\n';
const LOCK = '# Verbo ADE: o lock do processo que usa a pasta (com o PID dele)\nserver.lock\n';
const QUARANTINE =
  '# Verbo ADE: os arquivos que não valiam, postos de lado, ficam só aqui\nquarantine/\n';
/** Os padrões de fora das saídas: as cópias, o contexto ao vivo, o lock e a quarentena. */
const REST = `${BACKUPS}\n${CONTEXT}\n${LOCK}\n${QUARANTINE}`;
/** Os padrões, cada um com a linha que o explica, separados por uma linha em branco. */
const BLOCK = `${OUTPUTS}\n${LOGS}\n${SCREENS}\n${REST}`;

function gitignore(dir: string): string {
  return readFileSync(join(dir, '.gitignore'), 'utf8');
}

describe('IgnoreRepository', () => {
  test('[CHIGNR-BUS-U01] without a .gitignore it creates one that ignores the command and test outputs', () => {
    const dir = root();
    expect(new IgnoreRepository(new FsAdapter(dir)).ensure()).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(gitignore(dir)).toBe(BLOCK);
  });

  test('[CHIGNR-BUS-U02] keeps what the user wrote and adds the patterns after a blank line', () => {
    const dir = root();
    writeFileSync(join(dir, '.gitignore'), '.DS_Store');
    new IgnoreRepository(new FsAdapter(dir)).ensure();
    expect(gitignore(dir)).toBe(`.DS_Store\n\n${BLOCK}`);
  });

  test('[CHIGNR-BUS-U03] a .gitignore that already has the patterns is left untouched', () => {
    const dir = root();
    const text =
      'node_modules/\n  chats/*/outputs/  \ntests/*/output.log\r\ntests/*/output.ansi\n*.bak\ncontext.json\nserver.lock\nquarantine/\n';
    writeFileSync(join(dir, '.gitignore'), text);
    const ignore = new IgnoreRepository(new FsAdapter(dir));
    expect(ignore.ensure()).toStrictEqual({ ok: true, value: false });
    expect(gitignore(dir)).toBe(text);
  });

  test('[CHIGNR-BUS-U04] running twice adds the patterns once', () => {
    const dir = root();
    writeFileSync(join(dir, '.gitignore'), 'tmp/\n');
    const ignore = new IgnoreRepository(new FsAdapter(dir));
    ignore.ensure();
    expect(ignore.ensure()).toStrictEqual({ ok: true, value: false });
    expect(gitignore(dir)).toBe(`tmp/\n\n${BLOCK}`);
  });

  test('[CHIGNR-BUS-U05] a failure reading or writing the .gitignore comes back as it is', () => {
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const ignore = new IgnoreRepository(
      new FaultyMock(new FsAdapter(root()), { '.gitignore': broken }),
    );
    expect(ignore.ensure()).toStrictEqual({ ok: false, error: broken });
  });

  test('[CHIGNR-BUS-U06] only the pattern that is missing is added, with its own comment line', () => {
    const outputs = root();
    writeFileSync(join(outputs, '.gitignore'), 'chats/*/outputs/\n');
    expect(new IgnoreRepository(new FsAdapter(outputs)).ensure()).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(gitignore(outputs)).toBe(`chats/*/outputs/\n\n${LOGS}\n${SCREENS}\n${REST}`);
    const logs = root();
    writeFileSync(join(logs, '.gitignore'), 'tests/*/output.log');
    expect(new IgnoreRepository(new FsAdapter(logs)).ensure()).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(gitignore(logs)).toBe(`tests/*/output.log\n\n${OUTPUTS}\n${SCREENS}\n${REST}`);
  });
});
