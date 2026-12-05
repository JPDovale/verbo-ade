import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { PidFileAdapter, type LockSystem } from './pid-file.adapter';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de configuração temporária e o caminho do lock nela. */
function lockFile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-lock-'));
  roots.push(dir);
  return join(dir, 'server.lock');
}

/** Um processo de mentira: o PID dele, a hora do boot e quais PIDs estão vivos. */
function system(pid: number, living: readonly number[], boot = 1000): LockSystem {
  const alive = new Set([pid, ...living]);
  return { pid, boot: () => boot, alive: (other) => alive.has(other) };
}

describe('PidFileAdapter', () => {
  test('[PIDFIL-BUS-U01] the first process takes the lock, with its PID and the boot time in the file', () => {
    const file = lockFile();
    const lock = new PidFileAdapter(file, system(10, []));
    expect(lock.acquire()).toStrictEqual({ ok: true, value: 10 });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toStrictEqual({ pid: 10, boot: 1000 });
    expect(lock.holder()).toStrictEqual({ ok: true, value: 10 });
    expect(readdirSync(join(file, '..'))).toStrictEqual(['server.lock']);
  });

  test('[PIDFIL-BUS-U02] a second process is told who holds it while the holder lives', () => {
    const file = lockFile();
    new PidFileAdapter(file, system(10, [])).acquire();
    const second = new PidFileAdapter(file, system(20, [10]));
    expect(second.acquire()).toStrictEqual({
      ok: false,
      error: {
        code: 'locked',
        message: `Outro processo do Verbo (PID 10) já está usando ${join(file, '..')}.`,
      },
    });
    expect(second.holder()).toStrictEqual({ ok: true, value: 10 });
    expect(second.release()).toStrictEqual({ ok: true, value: false });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toStrictEqual({ pid: 10, boot: 1000 });
  });

  test('[PIDFIL-BUS-U03] the lock of a dead process is taken over', () => {
    const file = lockFile();
    new PidFileAdapter(file, system(10, [])).acquire();
    const second = new PidFileAdapter(file, system(20, []));
    expect(second.holder()).toStrictEqual({ ok: true, value: null });
    expect(second.acquire()).toStrictEqual({ ok: true, value: 20 });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toStrictEqual({ pid: 20, boot: 1000 });
    expect(readdirSync(join(file, '..'))).toStrictEqual(['server.lock']);
  });

  test('[PIDFIL-BUS-U04] a lock from before the machine booted is taken over, even if its PID is alive again', () => {
    const file = lockFile();
    writeFileSync(file, JSON.stringify({ pid: 10, boot: 500 }));
    const lock = new PidFileAdapter(file, system(20, [10]));
    expect(lock.holder()).toStrictEqual({ ok: true, value: null });
    expect(lock.acquire()).toStrictEqual({ ok: true, value: 20 });
  });

  test('[PIDFIL-BUS-U05] a file that does not name an owner does not hold the folder', () => {
    const file = lockFile();
    writeFileSync(file, 'lixo');
    expect(new PidFileAdapter(file, system(20, [])).acquire()).toStrictEqual({
      ok: true,
      value: 20,
    });
  });

  test('[PIDFIL-BUS-U06] taking it again is fine for the holder, and only the holder releases it', () => {
    const file = lockFile();
    const lock = new PidFileAdapter(file, system(10, []));
    lock.acquire();
    expect(lock.acquire()).toStrictEqual({ ok: true, value: 10 });
    expect(lock.release()).toStrictEqual({ ok: true, value: true });
    expect(existsSync(file)).toBe(false);
    expect(lock.release()).toStrictEqual({ ok: true, value: false });
  });
});
