import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { NodePtyAdapter } from './node-pty.adapter';

const folder = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-pty-')));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const env = { SHELL: '/bin/false', PATH: '/usr/bin:/bin', GH_TOKEN: 'segredo' };
const adapter = new NodePtyAdapter(env, '/bin/sh');

/** Um shell de mentira, que só diz quem é (sem depender da configuração de ninguém). */
function fake(name: string): string {
  const path = join(folder, name);
  writeFileSync(path, `#!/bin/sh\necho "sou ${name}"\n`, { mode: 0o755 });
  return path;
}

describe('NodePtyAdapter', () => {
  test('[NODPTY-BUS-E01] runs a real shell in the folder, with the variables given and not the server secrets, and resizes it', async () => {
    const opened = adapter.open(folder, { PORT: '20001' }, { cols: 90, rows: 30 });
    const shell = (opened.ok && opened.value) || undefined;
    const seen = { output: '' };
    shell?.onData((data) => (seen.output += data));
    shell?.resize({ cols: 100, rows: 40 });
    shell?.write('stty size; pwd; echo "porta=$PORT token=${GH_TOKEN:-nenhum}"; exit 3\n');
    expect(await shell?.exit).toBe(3);
    // O shell escreve o prompt quando quer: ele sai das linhas antes de compará-las.
    const lines = seen.output.replaceAll('$ ', '').split('\r\n');
    expect(lines.filter((line) => line === '40 100')).toStrictEqual(['40 100']);
    expect(lines.filter((line) => line === folder)).toStrictEqual([folder]);
    expect(lines.filter((line) => line === 'porta=20001 token=nenhum')).toStrictEqual([
      'porta=20001 token=nenhum',
    ]);
  });

  test('[NODPTY-BUS-E02] closing ends the shell; writing or resizing after is ignored', async () => {
    const opened = adapter.open(folder, {}, { cols: 80, rows: 24 });
    const shell = (opened.ok && opened.value) || undefined;
    shell?.kill();
    expect(typeof (await shell?.exit)).toBe('number');
    shell?.write('x');
    shell?.resize({ cols: 1, rows: 1 });
    shell?.kill();
    expect(opened.ok).toBe(true);
  });

  test('[NODPTY-BUS-E03] a folder that is gone does not open', () => {
    expect(adapter.open(join(folder, 'sumiu'), {}, { cols: 80, rows: 24 })).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: `A pasta não existe: ${join(folder, 'sumiu')}` },
    });
  });

  test('[NODPTY-BUS-E04] the shell of the account comes first; without a real one, SHELL', async () => {
    const ofAccount = fake('conta');
    const ofVariable = fake('variavel');
    const opened = async (account: string | null) => {
      const shell = new NodePtyAdapter({ ...env, SHELL: ofVariable }, account).open(
        folder,
        {},
        { cols: 80, rows: 24 },
      );
      const seen = { output: '' };
      const running = (shell.ok && shell.value) || undefined;
      running?.onData((data) => (seen.output += data));
      await running?.exit;
      return seen.output;
    };
    expect(await opened(ofAccount)).toBe('sou conta\r\n');
    expect(await opened('/usr/sbin/nologin')).toBe('sou variavel\r\n');
    expect(await opened(null)).toBe('sou variavel\r\n');
  });
});
