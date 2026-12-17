import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { BackgroundRepository } from '../repositories/background.repository';
import { StartService } from './start.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(done);
  });
}

const AT = '2026-12-17T10:00:00.000Z';
const LATER = '2026-12-17T10:05:00.000Z';

/** O que o agente do chat `c1`, no projeto `/work/loja`, pede. */
const ORDER = { chat: 'c1', command: 'pnpm dev', home: '/work/loja' };

/**
 * A máquina com o `machine.yaml` dado, os projetos `/work/loja` e `/work/blog` no git, o supervisor
 * de mentira (o comando `quebra` nem começa) e o registro dos comandos em background.
 */
function world(machine = 'version: 1\nlimits: {}\n') {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-commands-start-'));
  roots.push(dir);
  writeFileSync(join(dir, 'machine.yaml'), machine);
  const supervisor = new ScriptedMock({}, ['quebra']);
  const transport = new RecordedMock();
  const background = new BackgroundRepository(transport);
  const clock = new FixedMock(AT);
  const start = new StartService(
    background,
    supervisor,
    new GitMock(['/work/loja', '/work/blog']),
    {
      limits: new LimitsRepository(new FsAdapter(dir)),
      clock,
    },
  );
  return { supervisor, transport, background, clock, start };
}

/** O comando `bg-t<n>` rodando, como começou. */
function started(n: number, cwd = '/work/loja') {
  return {
    id: `bg-t${String(n)}`,
    chat: 'c1',
    command: 'pnpm dev',
    cwd,
    startedAt: AT,
    status: 'running',
    code: null,
  };
}

/** O que a máquina de limite 1 diz a quem passa dele. */
const FULL =
  'Esta máquina já tem 1 comando(s) em background rodando, o limite dela (Configurações → Máquina). Pare um com background_stop ou espere um terminar.';

describe('StartService', () => {
  test('[STAR1-BUS-U01] starts the command on the spot in the folder of the chat, with the server environment and no time limit', async () => {
    const w = world();
    expect(await w.start.execute({ ...ORDER, command: '  pnpm dev ' })).toStrictEqual({
      ok: true,
      value: started(1),
    });
    expect(
      w.supervisor.spawned.map(({ script, cwd, env, limit }) => [script, cwd, env, limit]),
    ).toStrictEqual([['pnpm dev', '/work/loja', {}, undefined]]);
    expect(w.background.list('c1')).toStrictEqual([started(1)]);
  });

  test('[STAR1-BUS-U02] what the command writes goes to the registry of the command', async () => {
    const w = world();
    await w.start.execute(ORDER);
    w.supervisor.spawned[0]?.say('pronto\n');
    expect(w.background.read('bg-t1', false)?.lines).toStrictEqual(['pronto']);
  });

  test('[STAR1-BUS-U03] another folder of the same project runs there', async () => {
    const w = world();
    expect(await w.start.execute({ ...ORDER, path: '/work/loja/app' })).toStrictEqual({
      ok: true,
      value: started(1, '/work/loja/app'),
    });
  });

  test('[STAR1-BUS-U04] a folder outside the project of the chat fails, and nothing starts', async () => {
    const w = world();
    expect(await w.start.execute({ ...ORDER, path: '/work/blog' })).toStrictEqual({
      ok: false,
      error: {
        code: 'outside-project',
        message: '/work/blog não é uma pasta do projeto /work/loja.',
      },
    });
    expect(w.supervisor.spawned).toStrictEqual([]);
  });

  test('[STAR1-BUS-U05] an empty command fails, and nothing starts', async () => {
    const w = world();
    expect(await w.start.execute({ ...ORDER, command: '   ' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-command', message: 'Diga o comando a rodar em background.' },
    });
    expect(w.supervisor.spawned).toStrictEqual([]);
  });

  test('[STAR1-BUS-U06] a chat without a folder needs one in path, and runs there', async () => {
    const w = world();
    expect(await w.start.execute({ ...ORDER, home: undefined })).toStrictEqual({
      ok: false,
      error: {
        code: 'no-folder',
        message: 'Esta conversa não tem uma pasta: diga em path onde rodar o comando.',
      },
    });
    expect(await w.start.execute({ ...ORDER, home: undefined, path: '/tmp/x' })).toStrictEqual({
      ok: true,
      value: started(1, '/tmp/x'),
    });
  });

  test('[STAR1-BUS-U07] at the limit of the machine, adding up every chat, the next one fails and does not start', async () => {
    const w = world('version: 1\nlimits:\n  background: 1\n');
    await w.start.execute(ORDER);
    expect(await w.start.execute({ ...ORDER, chat: 'c2' })).toStrictEqual({
      ok: false,
      error: { code: 'background-limit', message: FULL },
    });
    expect(w.supervisor.spawned.length).toBe(1);
  });

  test('[STAR1-BUS-U08] without the key in machine.yaml the limit is 8', async () => {
    const w = world();
    await Promise.all(Array.from({ length: 8 }, () => w.start.execute(ORDER)));
    const refused = await w.start.execute(ORDER);
    expect(refused.ok || refused.error.message).toBe(FULL.replace('tem 1', 'tem 8'));
    expect(w.supervisor.spawned.length).toBe(8);
  });

  test('[STAR1-BUS-U09] an ended command frees its place under the limit', async () => {
    const w = world('version: 1\nlimits:\n  background: 1\n');
    await w.start.execute(ORDER);
    w.supervisor.spawned[0]?.finish(0);
    await settle();
    expect((await w.start.execute(ORDER)).ok).toBe(true);
  });

  test('[STAR1-BUS-U10] a command that does not start comes back as the error, and nothing is kept', async () => {
    const w = world();
    expect(await w.start.execute({ ...ORDER, command: 'quebra' })).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: 'Não deu para rodar: quebra' },
    });
    expect(w.background.list('c1')).toStrictEqual([]);
  });

  test('[STAR1-BUS-U11] a command that ends by itself is exited with its code, and with no code when a signal from outside killed it', async () => {
    const w = world();
    await w.start.execute(ORDER);
    await w.start.execute(ORDER);
    w.clock.set(LATER);
    w.supervisor.spawned[0]?.finish(3);
    w.supervisor.spawned[1]?.finish(null);
    await settle();
    expect(w.background.list('c1')).toStrictEqual([
      { ...started(2), status: 'exited', code: null, endedAt: LATER },
      { ...started(1), status: 'exited', code: 3, endedAt: LATER },
    ]);
  });

  test('[STAR1-BUS-U12] the clients are told of the chat when the command starts and when it ends', async () => {
    const w = world();
    await w.start.execute(ORDER);
    expect(w.transport.published).toStrictEqual([
      { name: 'commands:background', data: { chat: 'c1' } },
    ]);
    w.supervisor.spawned[0]?.finish(0);
    await settle();
    expect(w.transport.published.length).toBe(2);
  });
});
