import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/docker/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { CreateService } from './create.service';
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

/**
 * Um projeto com a receita (o `pnpm install` termina com o código de `setup`; a aplicação responde
 * na hora, ou nunca, com `answering` falso) e a subida montada como no servidor, na pasta dele.
 */
function world(setup = 0, answering = true) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nsetup: [pnpm install]\nrun: pnpm dev\nports:\n  - env: PORT\n',
  );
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
  const run = new RunService(runs, new ScriptedMock({ 'pnpm install': setup }), table);
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, new RecordedMock()),
    runs,
  );
  const git = new FixedGit([project], 'Ana', { all: ['main'], current: 'main' });
  const clock = new FixedMock();
  const create = new CreateService(
    new RegisterService(records, git, new FsAdapter(folder()), clock),
    new StartService(prepare, new LaunchService(records, runs, stage, run), view),
    view,
  );
  const look = new LookService(records, runs, view, plans);
  return { project, records, clock, look, rise: new RiseService(create, look, clock) };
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

  test('[RISE0-BUS-U02] waiting, it comes back once the application answers', async () => {
    const { project, clock, look, rise } = world();
    const risen = rise.execute(project, { wait: true, minutes: 15 });
    await settle();
    await clock.elapse();
    await settle();
    expect(await risen).toStrictEqual({
      ok: true,
      value: { kind: 'settled', look: look.execute(project) },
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
      value: { kind: 'settled', look: look.execute(project) },
    });
    expect(look.execute(project)?.sandbox.status).toBe('failed');
  });

  test('[RISE0-BUS-U04] an application that never answers ends the wait after the minutes given', async () => {
    const { project, clock, rise } = world(0, false);
    const risen = rise.execute(project, { wait: true, minutes: 1 });
    await settle();
    await Array.from({ length: 30 }).reduce<Promise<void>>(
      (previous) => previous.then(() => clock.elapse()).then(settle),
      Promise.resolve(),
    );
    expect(await risen).toStrictEqual({ ok: true, value: { kind: 'late', path: project } });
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
});
