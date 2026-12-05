import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test, vi } from 'vitest';
import type { ProcessTree } from '../../../../../shared/kernel/process-tree';
import { LinuxProcAdapter } from '../../process-tree/adapters/linux-proc.adapter';
import { ChildProcessAdapter, type Machine } from './child-process.adapter';

/** O ambiente mínimo para o shell achar os programas. */
const PATH = '/usr/bin:/bin';

/** A árvore de processos do Linux, que anota cada parada (o líder e se foi à força). */
function posixTree(stops: string[] = []): ProcessTree {
  const linux = new LinuxProcAdapter();
  return {
    list: () => linux.list(),
    stop: (leader, force) => {
      stops.push(`${String(leader)}:${String(force)}`);
      return linux.stop(leader, force);
    },
  };
}

const MACHINE: Machine = { tree: posixTree(), interpreter: 'sh' };

const roots: string[] = [];

function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-supervisor-')));
  roots.push(dir);
  return dir;
}

const strangers: ChildProcess[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  strangers.splice(0).forEach((child) => child.kill('SIGKILL'));
});

/** Um processo que o supervisor não abriu, num grupo só dele. */
function stranger(): number {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    detached: true,
    stdio: 'ignore',
  });
  strangers.push(child);
  return child.pid ?? 0;
}

/** O livro dos grupos num arquivo da pasta dada, com a identidade do `/proc`. */
function ledgerIn(dir: string) {
  const linux = new LinuxProcAdapter();
  return { file: join(dir, 'supervised.json'), identity: (pid: number) => linux.identity(pid) };
}

describe('ChildProcessAdapter', () => {
  test('[CHILDP-BUS-U01] runs the shell line in the folder, with the given environment, and ends with its exit code', async () => {
    const dir = folder();
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).spawn(
      'printf "%s|%s" "$(pwd)" "$PORTA"; exit 3',
      dir,
      { PORTA: '5173' },
    );
    assert(spawned.ok);
    const pieces: string[] = [];
    spawned.value.onOutput((text) => pieces.push(text));
    expect(await spawned.value.exit).toBe(3);
    expect(pieces.join('')).toBe(`${dir}|5173`);
  });

  test('[CHILDP-BUS-U02] the Verbo variables and the credentials of the base environment are not passed, the rest and its own environment are', async () => {
    const base = {
      PATH,
      VERBO_X: 'verbo',
      ANTHROPIC_API_KEY: 'anthropic',
      GITHUB_TOKEN: 'github',
      CLAUDE_CONFIG_DIR: 'claude',
      GIT_DIR: 'git',
      OPENAI_API_KEY: 'openai',
      KEEP: 'fica',
      GONE: undefined,
    };
    const spawned = new ChildProcessAdapter(base, MACHINE).spawn(
      'printf "%s," "${VERBO_X-x}" "${ANTHROPIC_API_KEY-x}" "${GITHUB_TOKEN-x}" "${CLAUDE_CONFIG_DIR-x}" "${GIT_DIR-x}" "${OPENAI_API_KEY-x}" "${GONE-x}" "${KEEP-x}" "${VERBO_PROPRIA-x}"',
      folder(),
      { VERBO_PROPRIA: 'própria' },
    );
    assert(spawned.ok);
    const pieces: string[] = [];
    spawned.value.onOutput((text) => pieces.push(text));
    expect(await spawned.value.exit).toBe(0);
    expect(pieces.join('')).toBe('x,x,x,x,x,x,x,fica,própria,');
  });

  test('[CHILDP-BUS-U03] the own environment wins over the base environment', async () => {
    const spawned = new ChildProcessAdapter({ PATH, PORTA: '3000' }, MACHINE).spawn(
      'printf "%s" "$PORTA"',
      folder(),
      { PORTA: '4000' },
    );
    assert(spawned.ok);
    const pieces: string[] = [];
    spawned.value.onOutput((text) => pieces.push(text));
    expect(await spawned.value.exit).toBe(0);
    expect(pieces.join('')).toBe('4000');
  });

  test('[CHILDP-BUS-U04] the stderr reaches every listener too', async () => {
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).spawn(
      'printf erro >&2; exit 1',
      folder(),
      {},
    );
    assert(spawned.ok);
    const first: string[] = [];
    const second: string[] = [];
    spawned.value.onOutput((text) => first.push(text));
    spawned.value.onOutput((text) => second.push(text));
    expect(await spawned.value.exit).toBe(1);
    expect([first.join(''), second.join('')]).toStrictEqual(['erro', 'erro']);
  });

  test('[CHILDP-BUS-U05] stop ends a long command and the children it opened (they hold the output open, so the exit only comes once all of them are gone), and the exit is null', async () => {
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).spawn(
      'sleep 30 & printf pronto; sleep 30',
      folder(),
      {},
    );
    assert(spawned.ok);
    await new Promise((resolve) => {
      spawned.value.onOutput(resolve);
    });
    expect(await spawned.value.stop()).toBe(undefined);
    expect(await spawned.value.exit).toBe(null);
  });

  test('[CHILDP-BUS-U06] stopping a command that already ended does nothing', async () => {
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).spawn('exit 0', folder(), {});
    assert(spawned.ok);
    expect(await spawned.value.exit).toBe(0);
    expect(await spawned.value.stop()).toBe(undefined);
    expect(await spawned.value.exit).toBe(0);
  });

  test('[CHILDP-BUS-U07] ${NAME} in its own environment is filled from the base environment, without what is not passed', async () => {
    const spawned = new ChildProcessAdapter(
      { PATH, VERBO_X: 'verbo', KEEP: 'fica' },
      MACHINE,
    ).spawn('printf "%s|%s|%s" "$PATH" "$EXTRA" "$OTHER"', folder(), {
      PATH: '/sandbox.docker:${PATH}',
      EXTRA: '${KEEP}-${VERBO_X}',
      OTHER: '${UNKNOWN}',
    });
    assert(spawned.ok);
    const pieces: string[] = [];
    spawned.value.onOutput((text) => pieces.push(text));
    expect(await spawned.value.exit).toBe(0);
    expect(pieces.join('')).toBe('/sandbox.docker:/usr/bin:/bin|fica-${VERBO_X}|${UNKNOWN}');
  });

  test('[CHILDP-BUS-U08] with a limit, a command that runs past it is stopped and counts as expired', async () => {
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).spawn('sleep 30', folder(), {}, 1);
    assert(spawned.ok);
    expect(spawned.value.expired()).toBe(false);
    expect(await spawned.value.exit).toBe(null);
    expect(spawned.value.expired()).toBe(true);
  });

  test('[CHILDP-BUS-U09] a command that ends within its limit keeps its exit code and never expires', async () => {
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).spawn('exit 4', folder(), {}, 1);
    assert(spawned.ok);
    expect(await spawned.value.exit).toBe(4);
    expect(spawned.value.expired()).toBe(false);
  });

  test('[CHILDP-BUS-U10] stopping asks the tree of the system to stop the group, then forces what is left', async () => {
    const stops: string[] = [];
    const spawned = new ChildProcessAdapter(
      { PATH },
      { tree: posixTree(stops), interpreter: 'sh' },
    ).spawn('sleep 30', folder(), {});
    assert(spawned.ok);
    await spawned.value.stop();
    const { pid } = spawned.value;
    expect(stops).toStrictEqual([`${String(pid)}:false`, `${String(pid)}:true`]);
  });

  test('[CHILDP-BUS-U11] a script runs by the program of its shebang, with the file as the last argument, in the folder and with the environment', async () => {
    const dir = folder();
    const file = join(dir, 'lint.sh');
    writeFileSync(file, '#!/usr/bin/env node\nconsole.log(process.cwd(), process.env.PORTA)\n');
    const spawned = new ChildProcessAdapter({ PATH: process.env.PATH }, MACHINE).script(file, dir, {
      PORTA: '5173',
    });
    assert(spawned.ok);
    const pieces: string[] = [];
    spawned.value.onOutput((text) => pieces.push(text));
    expect(await spawned.value.exit).toBe(0);
    expect(pieces.join('')).toBe(`${dir} 5173\n`);
  });

  test('[CHILDP-BUS-U12] a script without a shebang runs by the interpreter the assembly gives, with its time', async () => {
    const dir = folder();
    const file = join(dir, "tipo's.sh");
    writeFileSync(file, 'printf "%s" "$0"; exit 2\n');
    const spawned = new ChildProcessAdapter({ PATH }, MACHINE).script(file, dir, {}, 5);
    assert(spawned.ok);
    const pieces: string[] = [];
    spawned.value.onOutput((text) => pieces.push(text));
    expect(await spawned.value.exit).toBe(2);
    expect(pieces.join('')).toBe(file);
    expect(spawned.value.expired()).toBe(false);
  });

  test('[CHILDP-BUS-U13] a script that cannot be read, or whose interpreter does not exist, does not run', () => {
    const dir = folder();
    const missing = join(dir, 'sumido.sh');
    expect(new ChildProcessAdapter({ PATH }, MACHINE).script(missing, dir, {})).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: `Não deu para ler: ${missing}` },
    });
    const file = join(dir, 'estranho.sh');
    writeFileSync(file, '#!/nao/existe\n');
    expect(new ChildProcessAdapter({ PATH }, MACHINE).script(file, dir, {})).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: `Não deu para rodar: /nao/existe ${file}` },
    });
  });

  test('[CHILDP-BUS-U14] the groups left by a previous life are reaped on start, but a reused pid is spared', async () => {
    const dir = folder();
    const ledger = ledgerIn(dir);
    const previous = new ChildProcessAdapter({ PATH }, { ...MACHINE, ledger }).spawn(
      'sleep 30',
      dir,
      {},
    );
    assert(previous.ok);
    const orphan = previous.value.pid;
    await vi.waitFor(() =>
      expect(
        JSON.parse(readFileSync(ledger.file, 'utf8')).map((entry: { pid: number }) => entry.pid),
      ).toStrictEqual([orphan]),
    );
    const reused = stranger();
    const written: unknown = JSON.parse(readFileSync(ledger.file, 'utf8'));
    writeFileSync(
      ledger.file,
      JSON.stringify([...[written].flat(), { pid: reused, identity: 'outra-vida/1' }]),
    );
    const stops: string[] = [];
    const next = new ChildProcessAdapter(
      { PATH },
      { tree: posixTree(stops), interpreter: 'sh', ledger },
    );
    expect(await next.reap()).toStrictEqual({ ok: true, value: 1 });
    expect(stops).toStrictEqual([`${String(orphan)}:true`]);
    expect(await previous.value.exit).toBe(null);
    const spared = await ledger.identity(reused);
    assert(spared.ok);
    expect(spared.value === null).toBe(false);
    expect(readFileSync(ledger.file, 'utf8')).toBe('[]\n');
  });

  test('[CHILDP-BUS-U15] without a ledger nothing is written and nothing is reaped', async () => {
    expect(await new ChildProcessAdapter({ PATH }, MACHINE).reap()).toStrictEqual({
      ok: true,
      value: 0,
    });
  });
});
