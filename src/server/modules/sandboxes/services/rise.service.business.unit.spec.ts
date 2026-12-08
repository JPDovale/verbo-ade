import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { CreateService } from './create.service';
import { HealthService } from './health.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { LookService } from './look.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RegisterService } from './register.service';
import { RiseService } from './rise.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { ViewService } from './view.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { GatherService } from './gather.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-rise-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

/** A receita de sempre: uma porta, que só precisa aceitar conexão. */
const PLAIN = 'version: 1\nsetup: [pnpm install]\nrun: pnpm dev\nports:\n  - env: PORT\n';

/** A receita com a API conferida pelo /health, além da porta que diz que a aplicação subiu. */
const HEALTHY = [
  'version: 1',
  'setup: [pnpm install]',
  'run: pnpm dev',
  'ports:',
  '  - env: PORT',
  '    open: true',
  '  - env: API_PORT',
  '    name: API',
  '    health: /health',
  '',
].join('\n');

/** As portas que a reserva dá, na ordem da receita (a primeira da faixa dos sandboxes, e a seguinte). */
const FIRST = 20000;
const SECOND = 20001;

/**
 * Um projeto com a receita (o `pnpm install` termina com o código de `setup`; a aplicação responde
 * na hora, ou nunca, com `answering` falso; as portas em `silent` do `table` não respondem) e a
 * subida montada como no servidor, na pasta dele.
 */
function world(setup = 0, answering = true, recipe = PLAIN) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const table = new TableMock([], answering);
  const compose = new YamlAdapter();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, new RecordedMock()),
  );
  const supervisor = new ScriptedMock({ 'pnpm install': setup });
  const run = new RunService(runs, supervisor, table);
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, new RecordedMock(), new MemoryLog()),
    runs,
  );
  const git = new FixedGit([project], 'Ana', { all: ['main'], current: 'main' });
  const clock = new FixedMock();
  const create = new CreateService(
    new RegisterService(records, git, new FsAdapter(folder()), clock),
    new GatherService(
      new StartService(
        prepare,
        new LaunchService(records, runs, stage, run),
        view,
        new MemoryLog(),
      ),
      view,
    ),
    view,
  );
  const look = new LookService(records, runs, view, plans);
  const health = new HealthService(records, plans, table, runs);
  const rise = new RiseService(create, look, health, clock);
  return { project, records, runs, table, supervisor, clock, look, rise };
}

/** Acaba as esperas do relógio, uma de cada vez, `count` vezes. */
function elapse(clock: FixedMock, count: number): Promise<void> {
  return Array.from({ length: count }).reduce<Promise<void>>(
    (previous) => previous.then(() => clock.elapse()).then(settle),
    Promise.resolve(),
  );
}

describe('RiseService', () => {
  test('[RISE0-BUS-U01] without waiting, it only asks the application up and gives the sandbox as it is', async () => {
    const { project, clock, rise } = world();
    const risen = await rise.execute(project, { wait: false, minutes: 15 });
    expect(risen.ok && risen.value.kind).toBe('asked');
    expect(risen.ok && risen.value.kind === 'asked' && risen.value.sandbox.status).toBe(
      'preparing',
    );
    expect(risen.ok && risen.value.kind === 'asked' && risen.value.path).toBe(project);
    expect(clock.sleeps).toStrictEqual([]);
  });

  test('[RISE0-BUS-U02] waiting, it comes back once the application answers, with the health of the port', async () => {
    const { project, clock, look, rise } = world();
    const risen = rise.execute(project, { wait: true, minutes: 15 });
    await settle();
    await clock.elapse();
    await settle();
    expect(await risen).toStrictEqual({
      ok: true,
      value: {
        kind: 'settled',
        look: look.execute(project),
        health: [{ variable: 'PORT', name: 'PORT', port: FIRST, path: null, healthy: true }],
      },
    });
    expect(look.execute(project)?.sandbox.status).toBe('running');
    expect(clock.sleeps).toStrictEqual([2000]);
  });

  test('[RISE0-BUS-U03] a setup that fails ends the wait with the sandbox failed', async () => {
    const { project, clock, look, rise } = world(1);
    const risen = rise.execute(project, { wait: true, minutes: 15 });
    await settle();
    await clock.elapse();
    await settle();
    expect(await risen).toStrictEqual({
      ok: true,
      value: { kind: 'settled', look: look.execute(project), health: [] },
    });
    expect(look.execute(project)?.sandbox.status).toBe('failed');
  });

  test('[RISE0-BUS-U04] an application that never answers ends the wait after the minutes given, with the port that did not answer', async () => {
    const { project, clock, look, rise } = world(0, false);
    const risen = rise.execute(project, { wait: true, minutes: 1 });
    await settle();
    await elapse(clock, 30);
    expect(await risen).toStrictEqual({
      ok: true,
      value: {
        kind: 'late',
        look: look.execute(project),
        health: [{ variable: 'PORT', name: 'PORT', port: FIRST, path: null, healthy: false }],
      },
    });
    expect(look.execute(project)?.sandbox.status).toBe('starting');
    expect(clock.sleeps.length).toBe(30);
  });

  test('[RISE0-BUS-U05] a sandbox removed during the wait comes back as gone', async () => {
    const { project, records, clock, rise } = world(0, false);
    const risen = rise.execute(project, { wait: true, minutes: 1 });
    await settle();
    // O sandbox da pasta do projeto: o nome da branch e o primeiro sufixo do relógio.
    expect(records.remove('main-t1')).toStrictEqual({ ok: true, value: 'main-t1' });
    await clock.elapse();
    await settle();
    expect(await risen).toStrictEqual({ ok: true, value: { kind: 'gone' } });
  });

  test('[RISE0-BUS-U06] the open port answering is not enough while the API health path does not answer', async () => {
    const { project, table, clock, look, rise } = world(0, true, HEALTHY);
    table.silent.add(SECOND);
    const risen = rise.execute(project, { wait: true, minutes: 1 });
    await settle();
    await elapse(clock, 30);
    expect(await risen).toStrictEqual({
      ok: true,
      value: {
        kind: 'late',
        look: look.execute(project),
        health: [
          { variable: 'PORT', name: 'PORT', port: FIRST, path: null, healthy: true },
          { variable: 'API_PORT', name: 'API', port: SECOND, path: '/health', healthy: false },
        ],
      },
    });
    const { sandbox } = look.execute(project) ?? {};
    expect([sandbox?.status, sandbox?.health]).toStrictEqual([
      'starting',
      { PORT: true, API_PORT: false },
    ]);
  });

  test('[RISE0-BUS-U07] a sandbox already up and healthy is not started again: the health is checked and it comes back at once', async () => {
    const { project, table, supervisor, clock, look, rise } = world(0, true, HEALTHY);
    const first = rise.execute(project, { wait: true, minutes: 15 });
    await settle();
    await clock.elapse();
    await settle();
    expect((await first).ok).toBe(true);
    const spawned = supervisor.spawned.length;
    const probed = table.probed.length;
    expect(await rise.execute(project, { wait: true, minutes: 15 })).toStrictEqual({
      ok: true,
      value: {
        kind: 'settled',
        look: look.execute(project),
        health: [
          { variable: 'PORT', name: 'PORT', port: FIRST, path: null, healthy: true },
          { variable: 'API_PORT', name: 'API', port: SECOND, path: '/health', healthy: true },
        ],
      },
    });
    expect(supervisor.spawned.length).toBe(spawned);
    expect(table.probed.slice(probed)).toStrictEqual([
      [FIRST, null],
      [SECOND, '/health'],
    ]);
    expect(clock.sleeps).toStrictEqual([2000]);
  });

  test('[RISE0-BUS-U08] a sandbox up with a service that stopped answering waits for it again, without starting anything', async () => {
    const { project, table, supervisor, clock, look, rise } = world(0, true, HEALTHY);
    const first = rise.execute(project, { wait: true, minutes: 15 });
    await settle();
    await clock.elapse();
    await settle();
    await first;
    const spawned = supervisor.spawned.length;
    table.silent.add(SECOND);
    const again = rise.execute(project, { wait: true, minutes: 15 });
    await settle();
    expect(look.execute(project)?.sandbox.health).toStrictEqual({ PORT: true, API_PORT: false });
    table.silent.delete(SECOND);
    await clock.elapse();
    await settle();
    const risen = await again;
    expect(risen.ok && risen.value.kind).toBe('settled');
    expect(look.execute(project)?.sandbox.health).toStrictEqual({ PORT: true, API_PORT: true });
    expect(supervisor.spawned.length).toBe(spawned);
    expect(clock.sleeps).toStrictEqual([2000, 2000]);
  });

  test('[RISE0-BUS-U09] a sandbox waiting in the project queue past the minutes comes back late, with its place in the queue', async () => {
    const { project, records, runs, clock, look, rise } = world();
    // Outro sandbox do projeto já no ar, com o limite de um.
    expect(records.setLimit(project, 1).ok).toBe(true);
    const other = folder();
    const put = records.put({
      id: 'outro',
      project,
      name: 'Outro',
      path: other,
      from: 'main',
      branch: 'outro',
      ports: {},
      open: null,
      prepared: true,
      created: '2026-11-26T12:00:00.000Z',
    });
    expect(put.ok).toBe(true);
    runs.set('outro', 'running');
    const risen = rise.execute(project, { wait: true, minutes: 1 });
    await settle();
    await elapse(clock, 30);
    const current = look.execute(project);
    expect(await risen).toStrictEqual({
      ok: true,
      value: { kind: 'late', look: current, health: [] },
    });
    expect(current?.sandbox.status).toBe('queued');
    expect(current?.position).toBe(1);
  });
});
