import { describe, expect, test } from 'vitest';
import { WindowsCimAdapter } from './windows-cim.adapter';

/** O que a consulta do CIM responde: o processo, o pai, as CPUs (em 100 ns) e a memória. */
const CIM = ['4 0 50000 0 4096', '900 4 10000000 20000000 1048576', 'torta', ''].join('\r\n');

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
});
