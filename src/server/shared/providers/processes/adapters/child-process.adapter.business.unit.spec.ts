import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import { ChildProcessAdapter } from './child-process.adapter';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const node = process.execPath;

describe('ChildProcessAdapter', () => {
  test('[CHILD-BUS-U01] collects the stdout, the stderr and the exit code', async () => {
    const script = "process.stdout.write('saída'); process.stderr.write('erro'); process.exit(3)";
    expect(await new ChildProcessAdapter().run(node, ['-e', script], {})).toStrictEqual({
      ok: true,
      value: { code: 3, stdout: 'saída', stderr: 'erro' },
    });
  });

  test('[CHILD-BUS-U02] joins an output written in many chunks', async () => {
    const script =
      "for (let i = 0; i < 3; i++) setTimeout(() => process.stdout.write('parte' + i + ';'), i * 20)";
    expect(await new ChildProcessAdapter().run(node, ['-e', script], {})).toStrictEqual({
      ok: true,
      value: { code: 0, stdout: 'parte0;parte1;parte2;', stderr: '' },
    });
  });

  test('[CHILD-BUS-U03] passes the arguments and exactly the given environment', async () => {
    const script =
      'process.stdout.write(JSON.stringify({ args: process.argv.slice(1), env: process.env }))';
    const result = await new ChildProcessAdapter().run(node, ['-e', script, 'a', 'b c'], {
      VERBO_ONLY: 'sim',
    });
    expect(result).toStrictEqual({
      ok: true,
      value: {
        code: 0,
        stdout: JSON.stringify({ args: ['a', 'b c'], env: { VERBO_ONLY: 'sim' } }),
        stderr: '',
      },
    });
  });

  test('[CHILD-BUS-U04] the program gets no input', async () => {
    const script =
      "process.stdin.on('data', () => {}).on('end', () => process.stdout.write('sem entrada'))";
    expect(await new ChildProcessAdapter().run(node, ['-e', script], {})).toStrictEqual({
      ok: true,
      value: { code: 0, stdout: 'sem entrada', stderr: '' },
    });
  });

  test('[CHILD-BUS-U05] a program killed by a signal has the code -1', async () => {
    const script = "process.kill(process.pid, 'SIGKILL')";
    expect(await new ChildProcessAdapter().run(node, ['-e', script], {})).toStrictEqual({
      ok: true,
      value: { code: -1, stdout: '', stderr: '' },
    });
  });

  test('[CHILD-BUS-U06] a program that does not exist fails without an exception', async () => {
    expect(await new ChildProcessAdapter().run('/verbo/missing', ['x'], {})).toStrictEqual({
      ok: false,
      error: {
        code: 'command-failed',
        message: '/verbo/missing não rodou: spawn /verbo/missing ENOENT',
      },
    });
  });
});

describe('ChildProcessAdapter.start', () => {
  test('[CHILD-BUS-U07] passes the arguments and the environment, hands each piece of the output to every listener and gives the program its input', async () => {
    const script =
      "process.stdout.write(JSON.stringify({ args: process.argv.slice(1), env: process.env })); process.stdin.once('data', (data) => { process.stderr.write('recebi ' + data); process.exit(4) })";
    const started = new ChildProcessAdapter().start(node, ['-e', script, 'a'], {
      VERBO_ONLY: 'sim',
    });
    assert(started.ok);
    const running = started.value;
    const pieces: string[] = [];
    running.onOutput((text) => pieces.push(text));
    await new Promise((resolve) => {
      running.onOutput(resolve);
    });
    running.write('código\n');
    const printed = JSON.stringify({ args: ['a'], env: { VERBO_ONLY: 'sim' } });
    expect(await running.exit).toStrictEqual({
      ok: true,
      value: { code: 4, stdout: printed, stderr: 'recebi código\n' },
    });
    expect(pieces).toStrictEqual([printed, 'recebi código\n']);
  });

  test('[CHILD-BUS-U08] kill ends the program, with the code -1 and what it said', async () => {
    const script = "process.stdout.write('pronto'); process.stdin.resume()";
    const started = new ChildProcessAdapter().start(node, ['-e', script], {});
    assert(started.ok);
    await new Promise((resolve) => {
      started.value.onOutput(resolve);
    });
    started.value.kill();
    expect(await started.value.exit).toStrictEqual({
      ok: true,
      value: { code: -1, stdout: 'pronto', stderr: '' },
    });
  });

  test('[CHILD-BUS-U09] a program that does not exist ends in a failure without an exception', async () => {
    const started = new ChildProcessAdapter().start('/verbo/missing', ['x'], {});
    assert(started.ok);
    expect(await started.value.exit).toStrictEqual({
      ok: false,
      error: {
        code: 'command-failed',
        message: '/verbo/missing não rodou: spawn /verbo/missing ENOENT',
      },
    });
  });

  test('[CHILD-BUS-U10] every listener gets each piece of the output', async () => {
    const started = new ChildProcessAdapter().start(
      node,
      ['-e', "process.stdout.write('saída')"],
      {},
    );
    assert(started.ok);
    const heard: string[] = [];
    started.value.onOutput((text) => heard.push(`a ${text}`));
    started.value.onOutput((text) => heard.push(`b ${text}`));
    await started.value.exit;
    expect(heard).toStrictEqual(['a saída', 'b saída']);
  });
});

describe('ChildProcessAdapter.attach', () => {
  test('[CHILD-BUS-U11] runs the program in the given folder with the arguments and exactly the given environment, and answers with its exit code', async () => {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-attach-')));
    roots.push(folder);
    const script =
      "require('fs').writeFileSync('seen.json', JSON.stringify({ args: process.argv.slice(1), env: process.env })); process.exit(4)";
    expect(
      await new ChildProcessAdapter().attach(
        node,
        ['-e', script, 'a', 'b c'],
        { ONLY: 'sim' },
        folder,
      ),
    ).toStrictEqual({ ok: true, value: 4 });
    expect(JSON.parse(readFileSync(join(folder, 'seen.json'), 'utf8'))).toStrictEqual({
      args: ['a', 'b c'],
      env: { ONLY: 'sim' },
    });
  });

  test('[CHILD-BUS-U12] the signals to stop are held only while the program runs, and a program that does not exist fails', async () => {
    const before = ['SIGINT', 'SIGTERM', 'SIGHUP'].map((signal) => process.listenerCount(signal));
    expect(
      await new ChildProcessAdapter().attach('/verbo/missing', [], {}, tmpdir()),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'command-failed',
        message: '/verbo/missing não rodou: spawn /verbo/missing ENOENT',
      },
    });
    expect(await new ChildProcessAdapter().attach(node, ['-e', ''], {}, tmpdir())).toStrictEqual({
      ok: true,
      value: 0,
    });
    expect(
      ['SIGINT', 'SIGTERM', 'SIGHUP'].map((signal) => process.listenerCount(signal)),
    ).toStrictEqual(before);
  });
});
