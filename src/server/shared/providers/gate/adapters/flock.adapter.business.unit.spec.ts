import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { FlockAdapter } from './flock.adapter';

const GB = 1024 ** 3;

/**
 * Uma pasta nova com o portão e, em `real/`, um pnpm que diz o que recebeu, se a vaga 1 está ocupada
 * e se roda marcado; com `nested` depois do comando, ele mesmo chama outro pnpm.
 */
function setup(slots: number, floor = 0) {
  const root = mkdtempSync(join(tmpdir(), 'verbo-gate-'));
  const real = join(root, 'real');
  const lock = join(root, 'gate', 'vagas', 'vaga-1');
  mkdirSync(real);
  writeFileSync(
    join(real, 'pnpm'),
    [
      '#!/bin/sh',
      `flock -n '${lock}' true && s=livre || s=ocupada`,
      'echo "$* $s ${VERBO_PESADO:-0}"',
      'if [ "$2" = nested ]; then pnpm inner; fi',
      '',
    ].join('\n'),
  );
  chmodSync(join(real, 'pnpm'), 0o755);
  const gate = new FlockAdapter({ folder: join(root, 'gate'), slots, floor });
  const bin = join(root, 'gate', 'bin');
  const env = { PATH: `${bin}:${real}:/usr/bin:/bin` };
  const run = (args: readonly string[]) =>
    execFileSync(join(bin, 'pnpm'), args, { encoding: 'utf8', env }).trim();
  const start = (args: readonly string[]) => spawn(join(bin, 'pnpm'), args, { env });
  return { root, gate, bin, lock, run, start };
}

/** Segura a trava até a entrada fechar: quando a promessa resolve, ela já é dele. */
async function holding(lock: string) {
  const holder = spawn('sh', ['-c', `exec flock '${lock}' sh -c 'echo held; exec cat'`]);
  await once(holder.stdout, 'data');
  return holder;
}

/** O que o comando escreveu, quando ele termina. */
async function output(command: ReturnType<typeof spawn>) {
  const chunks: Buffer[] = [];
  command.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
  await once(command, 'close');
  return Buffer.concat(chunks).toString('utf8').trim();
}

describe('FlockAdapter', () => {
  test('[FLOCK-BUS-U01] writes the pnpm, the npx and a script that puts them first in the PATH', () => {
    const { root, gate, bin } = setup(1);
    const env = join(root, 'gate', 'env.sh');
    const zdotdir = join(root, 'gate', 'zsh');
    expect(gate.install()).toStrictEqual({ ok: true, value: { bin, env, zdotdir } });
    expect(readFileSync(env, 'utf8')).toBe(`export PATH='${bin}':"$PATH"\n`);
    expect(statSync(join(bin, 'npx')).mode & 0o777).toBe(0o755);
  });

  test('[FLOCK-BUS-U08] the zsh files read the person ones and end with the gate first in the PATH', () => {
    const { root, gate, bin } = setup(1);
    gate.install();
    const own = (name: string) => `"\${VERBO_ZDOTDIR:-$HOME}/${name}"`;
    const read = (name: string) => readFileSync(join(root, 'gate', 'zsh', name), 'utf8');
    const head = (name: string) =>
      `# Gerado pelo Verbo ADE (não edite).\nif [ -r ${own(name)} ]; then . ${own(name)}; fi\n`;
    const first = `export PATH='${bin}':"$PATH"\n`;
    expect(['.zshenv', '.zprofile', '.zshrc', '.zlogin'].map(read)).toStrictEqual([
      head('.zshenv'),
      head('.zprofile'),
      `${head('.zshrc')}${first}`,
      `${head('.zlogin')}${first}`,
    ]);
  });

  test('[FLOCK-BUS-U02] installing and formatting go straight to the real pnpm, outside a slot', () => {
    const { gate, run } = setup(1);
    gate.install();
    expect([run(['install']), run(['exec', 'prettier', '--check', '.'])]).toStrictEqual([
      'install livre 0',
      'exec prettier --check . livre 0',
    ]);
  });

  test('[FLOCK-BUS-U03] tests, types, lint and builds run inside a slot, marked as heavy', () => {
    const { gate, run } = setup(1);
    gate.install();
    const lines = [['exec', 'vitest', 'run'], ['test:front:aluno'], ['lint:check'], ['typecheck']];
    expect(lines.map((args) => run(args))).toStrictEqual([
      'exec vitest run ocupada 1',
      'test:front:aluno ocupada 1',
      'lint:check ocupada 1',
      'typecheck ocupada 1',
    ]);
  });

  test('[FLOCK-BUS-U04] a pnpm opened inside a slot does not wait for the slot again', () => {
    const { gate, run } = setup(1);
    gate.install();
    expect(run(['test', 'nested'])).toBe('test nested ocupada 1\ninner ocupada 1');
  });

  test('[FLOCK-BUS-U05] with the only slot taken, a heavy command waits and runs once it is free', async () => {
    const { gate, lock, start } = setup(1);
    gate.install();
    const holder = await holding(lock);
    const waiting = start(['exec', 'vitest', 'run']);
    const [said] = await once(waiting.stderr, 'data');
    holder.stdin.end();
    expect([String(said).trim(), await output(waiting)]).toStrictEqual([
      'verbo: pnpm espera a vez dos comandos pesados (1 por vez na máquina)',
      'exec vitest run ocupada 1',
    ]);
  });

  test('[FLOCK-BUS-U06] with another slot taken and too little memory free, the free slot stays closed', async () => {
    const { gate, lock, start } = setup(2, 1024 * 1024 * GB);
    gate.install();
    const holder = await holding(lock);
    const waiting = start(['typecheck']);
    const [said] = await once(waiting.stderr, 'data');
    holder.stdin.end();
    expect([String(said).trim(), await output(waiting)]).toStrictEqual([
      'verbo: pnpm espera a vez dos comandos pesados (2 por vez na máquina)',
      'typecheck ocupada 1',
    ]);
  });

  test('[FLOCK-BUS-U07] a folder that cannot be made is a failure, not an exception', () => {
    const { root } = setup(1);
    writeFileSync(join(root, 'file'), '');
    const gate = new FlockAdapter({ folder: join(root, 'file', 'gate'), slots: 1, floor: GB });
    expect(gate.install()).toStrictEqual({
      ok: false,
      error: {
        code: 'gate-install-failed',
        message: `O portão não foi instalado: ENOTDIR: not a directory, mkdir '${join(root, 'file', 'gate', 'bin')}'`,
      },
    });
  });
});
