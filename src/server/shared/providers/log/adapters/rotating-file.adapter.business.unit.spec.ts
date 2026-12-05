import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import { RotatingFileAdapter } from './rotating-file.adapter';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-log-'));
  roots.push(dir);
  return join(dir, 'logs');
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** As linhas JSON de um arquivo do registro. */
function linesOf(file: string): Record<string, unknown>[] {
  return readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line): Record<string, unknown> => JSON.parse(line));
}

const LARGE = { maxBytes: 1024 * 1024, keep: 2 };

describe('RotatingFileAdapter', () => {
  test('[ROTATI-BUS-U01] each entry is a JSON line with its id, and the id comes back', () => {
    const logs = folder();
    const written = new RotatingFileAdapter(logs, LARGE).write({
      level: 'info',
      scope: 'server',
      message: 'no ar',
    });
    const [line] = linesOf(join(logs, 'server.log'));
    const { at, id, ...rest } = line ?? {};
    expect(rest).toStrictEqual({ level: 'info', scope: 'server', message: 'no ar' });
    expect(written).toStrictEqual({ ok: true, value: id });
    expect([typeof at, /^[0-9a-f]{8}$/.test(String(id))]).toStrictEqual(['string', true]);
  });

  test('[ROTATI-BUS-U02] the error goes with its stack, and the mirror gets a short line with the id', () => {
    const logs = folder();
    const mirrored: string[] = [];
    const error = new Error('quebrou');
    const written = new RotatingFileAdapter(logs, LARGE, (line) => mirrored.push(line)).write({
      level: 'error',
      scope: 'notes:read',
      message: 'O handler lançou.',
      error,
    });
    const [line] = linesOf(join(logs, 'server.log'));
    assert(written.ok);
    expect([line?.['error'], mirrored]).toStrictEqual([
      error.stack,
      [`[notes:read] O handler lançou. (${written.value})`],
    ]);
  });

  test('[ROTATI-BUS-U03] past the size, the file turns into .1, the .1 into .2, and the oldest leaves', () => {
    const logs = folder();
    const log = new RotatingFileAdapter(logs, { maxBytes: 150, keep: 2 });
    const entry = (message: string) => log.write({ level: 'info', scope: 's', message });
    ['primeira', 'segunda', 'terceira', 'quarta'].map(entry);
    expect([
      linesOf(join(logs, 'server.log')).map((line) => line['message']),
      linesOf(join(logs, 'server.1.log')).map((line) => line['message']),
      linesOf(join(logs, 'server.2.log')).map((line) => line['message']),
      existsSync(join(logs, 'server.3.log')),
    ]).toStrictEqual([['quarta'], ['terceira'], ['segunda'], false]);
  });

  test('[ROTATI-BUS-U04] a folder that cannot be created fails with log-failed', () => {
    const logs = folder();
    writeFileSync(logs, 'um arquivo no lugar da pasta');
    const written = new RotatingFileAdapter(logs, LARGE).write({
      level: 'info',
      scope: 's',
      message: 'm',
    });
    assert(!written.ok);
    expect(written.error.code).toBe('log-failed');
  });
});
