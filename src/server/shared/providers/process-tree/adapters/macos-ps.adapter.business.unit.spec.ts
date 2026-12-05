import { describe, expect, test } from 'vitest';
import { MacosPsAdapter } from './macos-ps.adapter';

/** O que o `ps` do macOS responde: as colunas alinhadas, sem cabeçalho. */
const PS = [
  '    1     0     1   1:02.50  12000',
  '  501     1   501   0:00.03   2048',
  '  777   501   501 1-02:03:04.5     10',
  'linha torta',
  '',
].join('\n');

describe('MacosPsAdapter', () => {
  test('[MACOSP-BUS-U01] reads every process from ps, with the CPU in ms and the memory in bytes', () => {
    const calls: string[] = [];
    const adapter = new MacosPsAdapter((file, args) => {
      calls.push([file, ...args].join(' '));
      return PS;
    });
    expect(adapter.list()).toStrictEqual({
      ok: true,
      value: [
        { pid: 1, parent: 0, group: 1, cpu: 62_500, memory: 12_000 * 1024 },
        { pid: 501, parent: 1, group: 501, cpu: 30, memory: 2048 * 1024 },
        { pid: 777, parent: 501, group: 501, cpu: 93_784_500, memory: 10 * 1024 },
      ],
    });
    expect(calls).toStrictEqual(['ps -A -o pid=,ppid=,pgid=,time=,rss=']);
  });

  test('[MACOSP-BUS-U02] a ps that fails is command-failed', () => {
    const adapter = new MacosPsAdapter(() => {
      throw new Error('sem ps');
    });
    expect(adapter.list()).toStrictEqual({
      ok: false,
      error: { code: 'command-failed', message: 'O ps não respondeu: sem ps' },
    });
  });

  test('[MACOSP-BUS-U03] stopping a group that is gone says so', () => {
    expect(new MacosPsAdapter(() => '').stop(2 ** 30, true)).toStrictEqual({
      ok: true,
      value: false,
    });
  });

  test('[MACOSP-BUS-U04] the identity is the start time from ps, and an empty or failing ps means the process is gone', async () => {
    const asked: string[] = [];
    const answers = [
      () => Promise.resolve('Thu Dec  5 10:00:00 2026\n'),
      () => Promise.resolve(''),
      () => Promise.reject(new Error('ps saiu com 1')),
    ];
    const adapter = new MacosPsAdapter(
      () => '',
      (file, args) => {
        asked.push([file, ...args].join(' '));
        return (answers.shift() ?? (() => Promise.resolve('')))();
      },
    );
    expect([
      await adapter.identity(900),
      await adapter.identity(901),
      await adapter.identity(902),
    ]).toStrictEqual([
      { ok: true, value: 'Thu Dec  5 10:00:00 2026' },
      { ok: true, value: null },
      { ok: true, value: null },
    ]);
    expect(asked).toStrictEqual([
      'ps -o lstart= -p 900',
      'ps -o lstart= -p 901',
      'ps -o lstart= -p 902',
    ]);
  });
});
