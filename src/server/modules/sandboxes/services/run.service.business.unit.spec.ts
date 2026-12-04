import { describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RunsRepository } from '../repositories/runs.repository';
import type { Check } from './health.service';
import { RunService } from './run.service';

const RECORD: SandboxRecord = {
  id: 'loja-t1',
  project: '/repos/loja',
  name: 'Loja',
  path: '/sandboxes/loja-t1',
  from: 'main',
  branch: null,
  ports: { PORT: 20000 },
  open: 'PORT',
  prepared: true,
  created: '2026-11-26T12:00:00.000Z',
};

/** A porta que diz que a aplicação subiu, conferida só pela conexão. */
const OPEN: Check = { variable: 'PORT', name: 'PORT', port: 20000, path: null };
/** A API, conferida pelo caminho de saúde. */
const API: Check = { variable: 'API_PORT', name: 'API', port: 20001, path: '/health' };

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

function world(
  answering = true,
  quick: Readonly<Record<string, number>> = {},
  broken: readonly string[] = [],
) {
  const runs = new RunsRepository();
  const supervisor = new ScriptedMock(quick, broken);
  const table = new TableMock([], answering);
  runs.set('loja-t1', 'preparing');
  return { runs, supervisor, table, run: new RunService(runs, supervisor, table) };
}

describe('RunService', () => {
  test('[RUN-BUS-U01] a watched command makes the sandbox run once the port answers, until it exits', async () => {
    const { runs, supervisor, run } = world();
    const running = run.execute(RECORD, 'pnpm dev', { PORT: '20000' }, [OPEN]);
    expect(runs.status('loja-t1')).toBe('starting');
    await settle();
    expect(runs.status('loja-t1')).toBe('running');
    expect(runs.health('loja-t1')).toStrictEqual({ PORT: true });
    expect(runs.active()).toStrictEqual(['loja-t1']);
    supervisor.spawned[0]?.say('\u001b[1mpronto\u001b[0m\n');
    supervisor.spawned[0]?.finish(0);
    expect(await running).toStrictEqual({ ok: true, value: 0 });
    expect(runs.current('loja-t1')).toBe(undefined);
    expect(runs.log('loja-t1')).toBe('▸ pnpm dev\npronto\n');
    expect(supervisor.spawned.map(({ script, cwd, env }) => ({ script, cwd, env }))).toStrictEqual([
      { script: 'pnpm dev', cwd: '/sandboxes/loja-t1', env: { PORT: '20000' } },
    ]);
  });

  test('[RUN-BUS-U02] an unwatched command leaves the state alone and returns the exit code', async () => {
    const { runs, run } = world(true, { 'pnpm install': 3 });
    expect(await run.execute(RECORD, 'pnpm install', {})).toStrictEqual({ ok: true, value: 3 });
    expect(runs.status('loja-t1')).toBe('preparing');
    expect(runs.log('loja-t1')).toBe('▸ pnpm install\n');
  });

  test('[RUN-BUS-U03] a port that never answers keeps the sandbox starting until the command exits', async () => {
    const { runs, supervisor, run } = world(false);
    const running = run.execute(RECORD, 'pnpm dev', {}, [OPEN]);
    await settle();
    expect(runs.status('loja-t1')).toBe('starting');
    supervisor.spawned[0]?.finish(1);
    expect(await running).toStrictEqual({ ok: true, value: 1 });
    expect(runs.status('loja-t1')).toBe('starting');
  });

  test('[RUN-BUS-U04] a command that does not start fails the sandbox with the reason', async () => {
    const { runs, run } = world(true, {}, ['pnpm dev']);
    expect(await run.execute(RECORD, 'pnpm dev', {}, [OPEN])).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: 'Não deu para rodar: pnpm dev' },
    });
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('Não deu para rodar: pnpm dev');
    expect(runs.current('loja-t1')).toBe(undefined);
  });

  test('[RUN-BUS-U05] a command stopped from outside returns no exit code', async () => {
    const { runs, supervisor, run } = world();
    const running = run.execute(RECORD, 'pnpm dev', {}, [OPEN]);
    await runs.current('loja-t1')?.stop();
    expect(await running).toStrictEqual({ ok: true, value: null });
    expect(supervisor.spawned[0]?.stopped).toBe(true);
  });

  test('[RUN-BUS-U06] with several ports to check, it runs only once all answer, and marks the ones that did', async () => {
    const { runs, supervisor, table, run } = world();
    table.silent.add(API.port);
    const running = run.execute(RECORD, 'pnpm dev', {}, [OPEN, API]);
    await settle();
    expect(runs.status('loja-t1')).toBe('starting');
    expect(runs.health('loja-t1')).toStrictEqual({ PORT: true, API_PORT: false });
    supervisor.spawned[0]?.finish(1);
    expect(await running).toStrictEqual({ ok: true, value: 1 });
    expect(runs.status('loja-t1')).toBe('starting');
  });

  test('[RUN-BUS-U07] every checked port answering makes it run, with each one healthy', async () => {
    const { runs, supervisor, run } = world();
    const running = run.execute(RECORD, 'pnpm dev', {}, [OPEN, API]);
    await settle();
    expect(runs.status('loja-t1')).toBe('running');
    expect(runs.health('loja-t1')).toStrictEqual({ PORT: true, API_PORT: true });
    supervisor.spawned[0]?.finish(0);
    await running;
  });
});
