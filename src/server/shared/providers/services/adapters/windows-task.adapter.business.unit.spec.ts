import { describe, expect, test } from 'vitest';
import { WindowsTaskAdapter, type TaskHost } from './windows-task.adapter';

/** Uma máquina que anota cada comando e falha nos roteirizados. */
function machine(failing: readonly string[] = []): { host: TaskHost; calls: string[] } {
  const calls: string[] = [];
  const run = (file: string, args: readonly string[]): string => {
    const call = [file, ...args].join(' ');
    calls.push(call);
    failing
      .filter((item) => item === call)
      .forEach(() => {
        throw new Error(`${file} falhou`);
      });
    return '';
  };
  return { host: { interpreter: 'cmd', run }, calls };
}

describe('WindowsTaskAdapter', () => {
  test('[WINTSK-BUS-U01] creates a logon task with the env and runs it', () => {
    const { host, calls } = machine();
    expect(
      new WindowsTaskAdapter(host).install({
        exec: 'C:\\verbo.exe',
        args: ['serve'],
        env: { A: '1' },
      }),
    ).toStrictEqual({ ok: true, value: 'Verbo ADE Server' });
    expect(calls).toStrictEqual([
      'schtasks /Create /F /SC ONLOGON /TN Verbo ADE Server /TR cmd /c set "A=1" && "C:\\\\verbo.exe" "serve"',
      'schtasks /Run /TN Verbo ADE Server',
    ]);
  });

  test('[WINTSK-BUS-U02] it is installed when the task answers the query', () => {
    const present = machine();
    const absent = machine(['schtasks /Query /TN Verbo ADE Server']);
    expect(new WindowsTaskAdapter(present.host).installed()).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(new WindowsTaskAdapter(absent.host).installed()).toStrictEqual({
      ok: true,
      value: false,
    });
    expect(present.calls).toStrictEqual(['schtasks /Query /TN Verbo ADE Server']);
  });

  test('[WINTSK-BUS-U03] uninstall deletes the task, and a failure is service-failed', () => {
    const working = machine();
    const failing = machine(['schtasks /Delete /F /TN Verbo ADE Server']);
    expect(new WindowsTaskAdapter(working.host).uninstall()).toStrictEqual({
      ok: true,
      value: 'Verbo ADE Server',
    });
    expect(working.calls).toStrictEqual(['schtasks /Delete /F /TN Verbo ADE Server']);
    expect(new WindowsTaskAdapter(failing.host).uninstall()).toStrictEqual({
      ok: false,
      error: { code: 'service-failed', message: 'schtasks falhou' },
    });
  });

  test('[WINTSK-BUS-U04] the task line opens the interpreter the assembly gives', () => {
    const { host, calls } = machine();
    new WindowsTaskAdapter({ ...host, interpreter: 'C:\\Windows\\System32\\cmd.exe' }).install({
      exec: 'C:\\verbo.exe',
      args: [],
      env: {},
    });
    expect(calls[0]?.split(' /TR ')[1]).toBe('C:\\Windows\\System32\\cmd.exe /c "C:\\\\verbo.exe"');
  });

  test('[WINTSK-BUS-U05] the task is only changed by an install: refresh rewrites nothing', () => {
    const { host, calls } = machine();
    expect(new WindowsTaskAdapter(host).refresh()).toStrictEqual({ ok: true, value: false });
    expect(calls).toStrictEqual([]);
  });
});
