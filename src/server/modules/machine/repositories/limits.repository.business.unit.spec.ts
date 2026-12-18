import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LimitsRepository } from './limits.repository';

const roots: string[] = [];

/** Uma pasta privada vazia. */
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limits-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A pasta privada com o `machine.yaml` dado. */
function written(text: string): string {
  const dir = folder();
  writeFileSync(join(dir, 'machine.yaml'), text);
  return dir;
}

const NONE = { tests: null, sandboxes: null, commands: null, background: 8 };

describe('LimitsRepository', () => {
  test('[MCLMR-BUS-U01] without the file, none of the three has a limit', () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    expect(limits.read()).toStrictEqual({ ok: true, value: NONE });
    expect(limits.limit('tests')).toBe(null);
  });

  test('[MCLMR-BUS-U02] reads the three limits of a valid file', () => {
    const dir = written('version: 1\nlimits:\n  tests: 2\n  sandboxes: 3\n  commands: 40\n');
    const limits = new LimitsRepository(new FsAdapter(dir));
    expect(limits.read()).toStrictEqual({
      ok: true,
      value: { tests: 2, sandboxes: 3, commands: 40, background: 8 },
    });
    expect([
      limits.limit('tests'),
      limits.limit('sandboxes'),
      limits.limit('commands'),
    ]).toStrictEqual([2, 3, 40]);
  });

  test('[MCLMR-BUS-U03] a missing key has no limit', () => {
    const limits = new LimitsRepository(
      new FsAdapter(written('version: 1\nlimits:\n  tests: 1\n')),
    );
    expect(limits.read()).toStrictEqual({
      ok: true,
      value: { tests: 1, sandboxes: null, commands: null, background: 8 },
    });
  });

  test('[MCLMR-BUS-U04] a file past the range counts as no limit, without throwing', () => {
    const dir = written('version: 1\nlimits:\n  tests: 21\n  commands: 2\n');
    const limits = new LimitsRepository(new FsAdapter(dir));
    expect(limits.read()).toStrictEqual({ ok: true, value: NONE });
    expect(limits.limit('commands')).toBe(null);
  });

  test('[MCLMR-BUS-U05] a file that is not valid YAML counts as no limit, without throwing', () => {
    const limits = new LimitsRepository(new FsAdapter(written('limits: [tests: 2\n')));
    expect(limits.read()).toStrictEqual({ ok: true, value: NONE });
  });

  test('[MCLMR-BUS-U06] writes the file without the keys with no limit, and reads it back', () => {
    const dir = folder();
    const limits = new LimitsRepository(new FsAdapter(dir));
    expect(limits.write({ tests: 3, sandboxes: null, commands: 8 })).toStrictEqual({
      ok: true,
      value: { tests: 3, sandboxes: null, commands: 8, background: 8 },
    });
    expect(readFileSync(join(dir, 'machine.yaml'), 'utf8')).toBe(
      'version: 1\nlimits:\n  tests: 3\n  commands: 8\n',
    );
    expect(limits.read()).toStrictEqual({
      ok: true,
      value: { tests: 3, sandboxes: null, commands: 8, background: 8 },
    });
  });

  test('[MCLMR-BUS-U07] whoever watches is told after each write', () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    const told: string[] = [];
    limits.watch(() => told.push('first'));
    limits.watch(() => told.push('second'));
    limits.write({ tests: 1, sandboxes: null, commands: null });
    expect(told).toStrictEqual(['first', 'second']);
  });

  test('[MCLMR-BUS-U08] a write the documents refuse comes back as the error, and nobody is told', () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    const told: string[] = [];
    limits.watch(() => told.push('told'));
    expect(limits.write({ tests: 1, sandboxes: null, commands: null })).toStrictEqual({
      ok: false,
      error,
    });
    expect(told).toStrictEqual([]);
  });

  test('[MCLMR-BUS-U09] a read the documents refuse comes back as the error, and the queues see no limit', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    expect(limits.read()).toStrictEqual({ ok: false, error });
    expect(limits.limit('sandboxes')).toBe(null);
  });

  test('[MCLMR-BUS-U10] reads the limit of background commands, always a number: 8 without the key', () => {
    const dir = written('version: 1\nlimits:\n  background: 3\n');
    expect([
      new LimitsRepository(new FsAdapter(dir)).limit('background'),
      new LimitsRepository(new FsAdapter(folder())).limit('background'),
    ]).toStrictEqual([3, 8]);
  });

  test('[MCLMR-BUS-U11] a background limit out of 1 to 32 makes the file invalid, and everything is the default', () => {
    const dir = written('version: 1\nlimits:\n  tests: 2\n  background: 33\n');
    const limits = new LimitsRepository(new FsAdapter(dir));
    expect(limits.read()).toStrictEqual({ ok: true, value: NONE });
    expect(limits.limit('background')).toBe(8);
  });

  test('[MCLMR-BUS-U12] writes the background limit and reads it back', () => {
    const dir = folder();
    const limits = new LimitsRepository(new FsAdapter(dir));
    limits.write({ tests: null, sandboxes: null, commands: null, background: 16 });
    expect(readFileSync(join(dir, 'machine.yaml'), 'utf8')).toBe(
      'version: 1\nlimits:\n  background: 16\n',
    );
    expect(limits.limit('background')).toBe(16);
  });

  test('[MCLMR-BUS-U13] a write without background keeps the one in the file', () => {
    const dir = written('version: 1\nlimits:\n  background: 2\n');
    const limits = new LimitsRepository(new FsAdapter(dir));
    expect(limits.write({ tests: 4, sandboxes: null, commands: null })).toStrictEqual({
      ok: true,
      value: { tests: 4, sandboxes: null, commands: null, background: 2 },
    });
    expect(readFileSync(join(dir, 'machine.yaml'), 'utf8')).toBe(
      'version: 1\nlimits:\n  tests: 4\n  background: 2\n',
    );
  });

  test('[MCLMR-BUS-U14] a read the documents refuse gives the background commands the default limit', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    expect(limits.limit('background')).toBe(8);
  });
});
