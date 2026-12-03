import { spawn, type ChildProcess } from 'node:child_process';
import { totalmem } from 'node:os';
import { afterEach, describe, expect, test } from 'vitest';
import { ProcAdapter } from './proc.adapter';

const children: ChildProcess[] = [];

afterEach(() => {
  children.splice(0).forEach((child) => child.kill('SIGKILL'));
});

/** Um processo que gasta um núcleo inteiro, num grupo só dele (como a aplicação de um sandbox). */
function busy(): number {
  const child = spawn(process.execPath, ['-e', 'for (;;) {}'], { detached: true, stdio: 'ignore' });
  children.push(child);
  return child.pid ?? 0;
}

/** Segura este processo pelo tempo dado, em ms (o outro segue gastando CPU nesse meio-tempo). */
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

describe('ProcAdapter', () => {
  test('[MPROC-BUS-U01] the first reading of a group has its memory and no CPU yet', () => {
    const read = new ProcAdapter().group(busy());
    expect(read.ok && read.value.cpu).toBe(0);
    expect(read.ok && read.value.memory > 0).toBe(true);
  });

  test('[MPROC-BUS-U02] the next reading has the CPU spent since the first', () => {
    const meter = new ProcAdapter();
    const leader = busy();
    meter.group(leader);
    pause(600);
    const read = meter.group(leader);
    expect(read.ok && read.value.cpu > 10).toBe(true);
  });

  test('[MPROC-BUS-U03] a process that does not exist spends nothing', () => {
    expect(new ProcAdapter().group(2 ** 30)).toStrictEqual({
      ok: true,
      value: { cpu: 0, memory: 0 },
    });
  });

  test('[MPROC-BUS-U04] the whole machine: some memory in use, never more than it has', () => {
    const read = new ProcAdapter().load();
    expect(read.ok && read.value.memory > 0).toBe(true);
    expect(read.ok && read.value.memory <= totalmem()).toBe(true);
  });

  test('[MPROC-BUS-U05] the CPU of the whole machine counts the core a process keeps busy', () => {
    const meter = new ProcAdapter();
    busy();
    meter.load();
    pause(600);
    const read = meter.load();
    expect(read.ok && read.value.cpu > 10).toBe(true);
  });
});
