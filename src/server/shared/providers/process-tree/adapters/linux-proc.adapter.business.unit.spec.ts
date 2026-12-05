import { spawn, type ChildProcess } from 'node:child_process';
import { afterEach, assert, describe, expect, test } from 'vitest';
import { LinuxProcAdapter } from './linux-proc.adapter';

const children: ChildProcess[] = [];

afterEach(() => {
  children.splice(0).forEach((child) => child.kill('SIGKILL'));
});

/** Um processo que gasta um núcleo inteiro, num grupo só dele (como a aplicação de um sandbox). */
function busy(): ChildProcess {
  const child = spawn(process.execPath, ['-e', 'for (;;) {}'], { detached: true, stdio: 'ignore' });
  children.push(child);
  return child;
}

/** Segura este processo pelo tempo dado, em ms (o outro segue gastando CPU nesse meio-tempo). */
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function rowOf(pid: number) {
  const listed = new LinuxProcAdapter().list();
  assert(listed.ok);
  return listed.value.find((row) => row.pid === pid);
}

describe('LinuxProcAdapter', () => {
  test('[LINUXP-BUS-U01] lists a process with its parent, its own group and its memory', () => {
    const pid = busy().pid ?? 0;
    const row = rowOf(pid);
    expect([row?.pid, row?.parent, row?.group]).toStrictEqual([pid, process.pid, pid]);
    expect((row?.memory ?? 0) > 0).toBe(true);
  });

  test('[LINUXP-BUS-U02] the CPU of a process grows while it works, in ms', () => {
    const pid = busy().pid ?? 0;
    const before = rowOf(pid)?.cpu ?? 0;
    pause(600);
    expect((rowOf(pid)?.cpu ?? 0) - before > 100).toBe(true);
  });

  test('[LINUXP-BUS-U03] stop ends the whole group of the leader, and a group that is gone says so', async () => {
    const child = busy();
    const pid = child.pid ?? 0;
    const exited = new Promise((done) => {
      child.once('exit', (_code, signal) => done(signal));
    });
    expect(new LinuxProcAdapter().stop(pid, false)).toStrictEqual({ ok: true, value: true });
    expect(await exited).toBe('SIGTERM');
    expect(new LinuxProcAdapter().stop(pid, true)).toStrictEqual({ ok: true, value: false });
  });

  test('[LINUXP-BUS-U04] the identity of a process is the boot and the tick it was born, and a process that is gone has none', async () => {
    const pid = busy().pid ?? 0;
    const linux = new LinuxProcAdapter();
    const first = await linux.identity(pid);
    assert(first.ok);
    expect(await linux.identity(pid)).toStrictEqual(first);
    expect(/^[0-9a-f-]{36}\/\d+$/.test(String(first.value))).toBe(true);
    expect(await linux.identity(2 ** 30)).toStrictEqual({ ok: true, value: null });
  });
});
