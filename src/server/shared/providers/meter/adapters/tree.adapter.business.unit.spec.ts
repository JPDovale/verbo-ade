import { spawn, type ChildProcess } from 'node:child_process';
import { statfsSync, statSync } from 'node:fs';
import { tmpdir, totalmem } from 'node:os';
import { afterEach, describe, expect, test } from 'vitest';
import type { ProcessRow, ProcessTree } from '../../../../../shared/kernel/process-tree';
import { fail, ok } from '../../../../../shared/kernel/result';
import { TreeAdapter } from './tree.adapter';

const children: ChildProcess[] = [];

afterEach(() => {
  children.splice(0).forEach((child) => child.kill('SIGKILL'));
});

/** Uma tabela de processos de mentira, que devolve o que a spec põe nela agora. */
function table(rows: { current: readonly ProcessRow[] }): ProcessTree {
  return { list: () => ok(rows.current), stop: () => ok(false) };
}

/** O líder 10 (o shell), o filho dele no grupo, um neto num grupo próprio e um estranho. */
function family(cpu: number): ProcessRow[] {
  return [
    { pid: 10, parent: 1, group: 10, cpu, memory: 100 },
    { pid: 11, parent: 10, group: 10, cpu, memory: 200 },
    { pid: 12, parent: 11, group: 12, cpu, memory: 300 },
    { pid: 20, parent: 1, group: 20, cpu: 99_999, memory: 9999 },
  ];
}

/** Um processo que gasta um núcleo inteiro. */
function busy(): void {
  const child = spawn(process.execPath, ['-e', 'for (;;) {}'], { detached: true, stdio: 'ignore' });
  children.push(child);
}

/** Segura este processo pelo tempo dado, em ms (o outro segue gastando CPU nesse meio-tempo). */
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

describe('TreeAdapter', () => {
  test('[TREE-BUS-U01] the first reading of a group sums the memory of the leader and its descendants, with no CPU yet', () => {
    const meter = new TreeAdapter(table({ current: family(0) }));
    expect(meter.group(10)).toStrictEqual({ ok: true, value: { cpu: 0, memory: 600 } });
  });

  test('[TREE-BUS-U02] the next reading has the CPU spent since the first, in percent of a core', () => {
    const rows = { current: family(1000) };
    const clock = { now: 10_000 };
    const meter = new TreeAdapter(table(rows), () => clock.now);
    meter.group(10);
    rows.current = family(1250);
    clock.now = 11_000;
    expect(meter.group(10)).toStrictEqual({ ok: true, value: { cpu: 75, memory: 600 } });
  });

  test('[TREE-BUS-U03] a process that does not exist spends nothing, and a table that fails is the failure', () => {
    const failing: ProcessTree = {
      list: () => fail({ code: 'command-failed', message: 'O ps não respondeu' }),
      stop: () => ok(false),
    };
    expect(new TreeAdapter(table({ current: family(0) })).group(2 ** 30)).toStrictEqual({
      ok: true,
      value: { cpu: 0, memory: 0 },
    });
    expect(new TreeAdapter(failing).group(10)).toStrictEqual({
      ok: false,
      error: { code: 'command-failed', message: 'O ps não respondeu' },
    });
  });

  test('[TREE-BUS-U04] the whole machine: some memory in use, never more than it has', () => {
    const read = new TreeAdapter(table({ current: [] })).load();
    expect(read.ok && read.value.memory > 0).toBe(true);
    expect(read.ok && read.value.memory <= totalmem()).toBe(true);
  });

  test('[TREE-BUS-U05] the CPU of the whole machine counts the core a process keeps busy', () => {
    const meter = new TreeAdapter(table({ current: [] }));
    busy();
    meter.load();
    pause(600);
    const read = meter.load();
    expect(read.ok && read.value.cpu > 10).toBe(true);
  });

  test('[TREE-BUS-U06] the disk of a folder: the device, the size and the used and free that fit in it', async () => {
    const folder = tmpdir();
    const size = statfsSync(folder);
    const read = await new TreeAdapter(table({ current: [] })).volume(folder);
    expect(read.ok && read.value.device).toBe(statSync(folder).dev);
    expect(read.ok && read.value.total).toBe(size.blocks * size.bsize);
    expect(read.ok && read.value.used > 0).toBe(true);
    expect(read.ok && read.value.used + read.value.free <= read.value.total).toBe(true);
  });

  test('[TREE-BUS-U07] a folder that does not exist has no disk: the error says why', async () => {
    expect(await new TreeAdapter(table({ current: [] })).volume('/verbo-nao-existe')).toStrictEqual(
      {
        ok: false,
        error: {
          code: 'disk-unreadable',
          message:
            "Não deu para ler o disco de /verbo-nao-existe: ENOENT: no such file or directory, stat '/verbo-nao-existe'",
        },
      },
    );
  });
});
