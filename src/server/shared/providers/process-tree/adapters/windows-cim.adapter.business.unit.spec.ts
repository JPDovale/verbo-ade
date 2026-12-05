import { describe, expect, test } from 'vitest';
import { WindowsCimAdapter } from './windows-cim.adapter';

/** O que a consulta do CIM responde: o processo, o pai, as CPUs (em 100 ns) e a memória. */
const CIM = ['4 0 50000 0 4096', '900 4 10000000 20000000 1048576', 'torta', ''].join('\r\n');

/** Um taskkill que não roda: estes casos só consultam. */
const NO_KILL = (): void => {};

/** Deixa as promessas pendentes andarem. */
async function settle(): Promise<void> {
  await new Promise((done) => {
    setImmediate(done);
  });
}

describe('WindowsCimAdapter', () => {
  test('[WINCIM-BUS-U01] the table comes from the previous CIM query (the first is empty), each process its own group', async () => {
    const calls: string[] = [];
    const adapter = new WindowsCimAdapter({
      powershell: 'ps.exe',
      run: NO_KILL,
      query: (file, args) => {
        calls.push([file, ...args.slice(0, 3)].join(' '));
        return Promise.resolve(CIM);
      },
    });
    expect(adapter.list()).toStrictEqual({ ok: true, value: [] });
    await settle();
    expect(adapter.list()).toStrictEqual({
      ok: true,
      value: [
        { pid: 4, parent: 0, group: 4, cpu: 5, memory: 4096 },
        { pid: 900, parent: 4, group: 900, cpu: 3000, memory: 1_048_576 },
      ],
    });
    expect(calls).toStrictEqual([
      'ps.exe -NoProfile -NonInteractive -Command',
      'ps.exe -NoProfile -NonInteractive -Command',
    ]);
  });

  test('[WINCIM-BUS-U02] one query at a time, and a failing one leaves the table empty', async () => {
    const answers = [() => Promise.resolve(CIM), () => Promise.reject(new Error('sem CIM'))];
    const calls: string[] = [];
    const adapter = new WindowsCimAdapter({
      powershell: 'ps.exe',
      run: NO_KILL,
      query: (file) => {
        calls.push(file);
        return (answers.shift() ?? (() => Promise.resolve('')))();
      },
    });
    adapter.list();
    adapter.list();
    expect(calls).toStrictEqual(['ps.exe']);
    await settle();
    adapter.list();
    await settle();
    expect(adapter.list()).toStrictEqual({ ok: true, value: [] });
  });

  test('[WINCIM-BUS-U03] stop kills the tree of the leader with taskkill, forced or not, and a tree that is gone says so', () => {
    const calls: string[] = [];
    const adapter = new WindowsCimAdapter({
      powershell: 'ps.exe',
      run: (file, args) => {
        const call = [file, ...args].join(' ');
        calls.push(call);
        [call]
          .filter((item) => item.endsWith('/F'))
          .forEach(() => {
            throw new Error('não achou');
          });
      },
    });
    expect(adapter.stop(900, false)).toStrictEqual({ ok: true, value: true });
    expect(adapter.stop(900, true)).toStrictEqual({ ok: true, value: false });
    expect(calls).toStrictEqual(['taskkill /pid 900 /T', 'taskkill /pid 900 /T /F']);
  });

  test('[WINCIM-BUS-U04] the identity is the creation date from the CIM, and nothing means the process is gone', async () => {
    const commands: string[] = [];
    const answers = [
      () => Promise.resolve('2026-12-05T10:00:00.0000000-03:00\r\n'),
      () => Promise.resolve(''),
    ];
    const adapter = new WindowsCimAdapter({
      powershell: 'ps.exe',
      run: NO_KILL,
      query: (_file, args) => {
        commands.push(args.at(-1) ?? '');
        return (answers.shift() ?? (() => Promise.reject(new Error('sem CIM'))))();
      },
    });
    expect([
      await adapter.identity(900),
      await adapter.identity(901),
      await adapter.identity(902),
    ]).toStrictEqual([
      { ok: true, value: '2026-12-05T10:00:00.0000000-03:00' },
      { ok: true, value: null },
      { ok: true, value: null },
    ]);
    expect(commands[0]).toBe(
      `(Get-CimInstance Win32_Process -Filter "ProcessId=900").CreationDate.ToString('o')`,
    );
  });
});
