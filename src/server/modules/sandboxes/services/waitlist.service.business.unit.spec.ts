import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { LimitService } from './limit.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';
import { FreedService } from './freed.service';
import { WaitlistService } from './waitlist.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-waitlist-'));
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

/** Um sandbox já preparado do projeto, na pasta dada (com a pasta do docker à parte). */
function sandboxOf(project: string, id: string, path: string, sidecar: string): SandboxRecord {
  return {
    id,
    project,
    name: id,
    path,
    from: 'main',
    branch: id,
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar,
  };
}

/**
 * Um projeto com a receita (já preparado: só o `pnpm dev`, que roda até alguém parar), três
 * sandboxes nas pastas `a`, `b` e `c`, e a subida, a parada, a fila e o limite montados como no
 * servidor, já ouvindo as trocas de estado.
 */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
  );
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put(sandboxOf(project, 'a', folder(), folder()));
  records.put(sandboxOf(project, 'b', folder(), folder()));
  records.put(sandboxOf(project, 'c', folder(), folder()));
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const table = new TableMock();
  const compose = new YamlAdapter();
  const docker = new RecordedMock();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const supervisor = new ScriptedMock();
  const launch = new LaunchService(records, runs, stage, new RunService(runs, supervisor, table));
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, docker, new MemoryLog()),
    runs,
  );
  const start = new StartService(prepare, launch, view, new MemoryLog());
  const waitlist = new WaitlistService(records, runs, start);
  const freed = new FreedService(records, waitlist);
  runs.watch((id, status) => void freed.execute(id, status));
  const stop = new StopService(records, runs, view, docker);
  return {
    project,
    records,
    runs,
    start,
    stop,
    waitlist,
    limit: new LimitService(records, waitlist),
  };
}

/** Um projeto com a receita já preparada (só o `pnpm dev`, que roda até alguém parar). */
function projectOf(): string {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
  );
  return project;
}

/**
 * Dois projetos, `a` (sandboxes `a1`, `a2` e `a3`) e `b` (`b1` e `b2`), e a subida, a parada, a fila
 * e os limites da máquina (com o de sandboxes dado) montados como no servidor: a fila anda quando
 * alguém sai do ar e quando o limite relido muda. `byHand` grava o mesmo `machine.yaml` (na pasta
 * `machineDir`) como a pessoa à mão, sem avisar a fila.
 */
function machineWorld(sandboxes: number) {
  const a = projectOf();
  const b = projectOf();
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put(sandboxOf(a, 'a1', folder(), folder()));
  records.put(sandboxOf(a, 'a2', folder(), folder()));
  records.put(sandboxOf(a, 'a3', folder(), folder()));
  records.put(sandboxOf(b, 'b1', folder(), folder()));
  records.put(sandboxOf(b, 'b2', folder(), folder()));
  const machineDir = folder();
  const limits = new LimitsRepository(new FsAdapter(machineDir));
  limits.write({ tests: null, sandboxes, commands: null });
  // O mesmo machine.yaml, editado sem a interface: ninguém é avisado.
  const byHand = new LimitsRepository(new FsAdapter(machineDir));
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const table = new TableMock();
  const compose = new YamlAdapter();
  const docker = new RecordedMock();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const run = new RunService(runs, new ScriptedMock(), table);
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, docker, new MemoryLog()),
    runs,
  );
  const launch = new LaunchService(records, runs, stage, run);
  const start = new StartService(prepare, launch, view, new MemoryLog());
  const waitlist = new WaitlistService(records, runs, start);
  runs.readMachine(() => limits.limit('sandboxes'));
  const freed = new FreedService(records, waitlist);
  runs.watch((id, status) => void freed.execute(id, status));
  runs.watchMachine(() => void Promise.resolve().then(() => waitlist.execute()));
  limits.watch(() => {
    runs.reread();
  });
  const stop = new StopService(records, runs, view, docker);
  return { a, records, runs, limits, byHand, machineDir, start, stop, waitlist };
}

/** O limite de sandboxes da máquina, gravado (os outros, sem limite). */
function machineLimit(limits: LimitsRepository, sandboxes: number | null): void {
  limits.write({ tests: null, sandboxes, commands: null });
}

describe('WaitlistService', () => {
  test('[WAITL-BUS-U01] past the limit of the project a sandbox waits in the queue, and goes up when one stops', async () => {
    const { project, records, runs, start, stop } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    expect((await start.execute('b')).ok && runs.status('b')).toBe('queued');
    expect((await start.execute('c')).ok && runs.status('c')).toBe('queued');
    await stop.execute('a');
    await settle();
    expect([runs.status('a'), runs.status('b'), runs.status('c')]).toStrictEqual([
      'stopped',
      'running',
      'queued',
    ]);
  });

  test('[WAITL-BUS-U02] stopping a sandbox in the queue only takes it out of it', async () => {
    const { project, records, runs, start, stop } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    await stop.execute('b');
    await settle();
    expect([runs.status('a'), runs.status('b')]).toStrictEqual(['running', 'stopped']);
    expect(runs.waiting()).toStrictEqual([]);
  });

  test('[WAITL-BUS-U03] a bigger limit takes the ones in the queue up at once, in the order they came', async () => {
    const { project, records, runs, start, limit } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('c');
    await start.execute('b');
    expect(await limit.execute(project, 2)).toStrictEqual({ ok: true, value: 2 });
    expect([runs.status('c'), runs.status('b')]).toStrictEqual(['running', 'queued']);
    expect(await limit.execute(project, null)).toStrictEqual({ ok: true, value: null });
    expect(runs.status('b')).toBe('running');
  });

  test('[WAITL-BUS-U04] the queue of another project stays as it is', async () => {
    const { project, records, runs, start, waitlist } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    expect(await waitlist.execute('/repos/outro')).toStrictEqual({ ok: true, value: [] });
    expect(runs.status('b')).toBe('queued');
  });

  test('[WAITL-BUS-U05] the limit of the machine holds the sandbox of another project with room: it waits for the machine', async () => {
    const { runs, start } = machineWorld(1);
    await start.execute('a1');
    expect((await start.execute('b1')).ok && runs.status('b1')).toBe('queued');
    expect([runs.status('a1'), runs.reason('b1')]).toStrictEqual(['running', 'machine']);
  });

  test('[WAITL-BUS-U06] stopping a sandbox in one project brings up the one waiting in another', async () => {
    const { runs, start, stop } = machineWorld(1);
    await start.execute('a1');
    await start.execute('b1');
    await stop.execute('a1');
    await settle();
    expect([runs.status('a1'), runs.status('b1'), runs.reason('b1')]).toStrictEqual([
      'stopped',
      'running',
      undefined,
    ]);
  });

  test('[WAITL-BUS-U07] the oldest waiting is skipped while its own project is at its limit, and the next one goes up', async () => {
    const { a, records, runs, start, stop } = machineWorld(2);
    records.setLimit(a, 1);
    await start.execute('a1');
    await start.execute('b1');
    await start.execute('a2');
    await start.execute('a3');
    await start.execute('b2');
    expect(runs.waiting()).toStrictEqual(['a2', 'a3', 'b2']);
    expect([runs.reason('a2'), runs.reason('a3'), runs.reason('b2')]).toStrictEqual([
      'project',
      'project',
      'machine',
    ]);
    await stop.execute('b1');
    await settle();
    expect(runs.waiting()).toStrictEqual(['a2', 'a3']);
    expect(runs.status('b2')).toBe('running');
  });

  test('[WAITL-BUS-U08] lowering the limit of the machine stops nothing, and raising or clearing it brings up the ones waiting', async () => {
    const { runs, limits, start } = machineWorld(2);
    await start.execute('a1');
    await start.execute('b1');
    machineLimit(limits, 1);
    await settle();
    await start.execute('a2');
    await start.execute('b2');
    expect([runs.status('a1'), runs.status('b1'), runs.status('a2')]).toStrictEqual([
      'running',
      'running',
      'queued',
    ]);
    machineLimit(limits, 3);
    await settle();
    expect([runs.status('a2'), runs.status('b2')]).toStrictEqual(['running', 'queued']);
    machineLimit(limits, null);
    await settle();
    expect([runs.status('b2'), runs.reason('b2')]).toStrictEqual(['running', undefined]);
  });

  test('[WAITL-BUS-U09] the reason goes from the project to the machine and back, as the places and the limits change', async () => {
    const { a, records, runs, limits, start, stop } = machineWorld(3);
    records.setLimit(a, 1);
    await start.execute('a1');
    await start.execute('b1');
    await start.execute('b2');
    await start.execute('a2');
    await start.execute('a3');
    expect([runs.reason('a2'), runs.reason('a3')]).toStrictEqual(['project', 'project']);
    machineLimit(limits, 2);
    await settle();
    await stop.execute('a1');
    await settle();
    expect([runs.reason('a2'), runs.reason('a3')]).toStrictEqual(['machine', 'machine']);
    machineLimit(limits, 3);
    await settle();
    expect([runs.status('a2'), runs.status('a3'), runs.reason('a3')]).toStrictEqual([
      'running',
      'queued',
      'project',
    ]);
  });

  test('[WAITL-BUS-U10] the limit of sandboxes raised by hand in machine.yaml counts at the next start: the ones waiting go up first, in the order they came', async () => {
    const { runs, byHand, start } = machineWorld(1);
    await start.execute('a1');
    await start.execute('b1');
    byHand.write({ tests: null, sandboxes: 2, commands: null });
    expect([runs.status('b1'), runs.reason('b1')]).toStrictEqual(['queued', 'machine']);
    expect((await start.execute('a2')).ok && runs.status('a2')).toBe('queued');
    await settle();
    expect([runs.status('a1'), runs.status('b1'), runs.status('a2')]).toStrictEqual([
      'running',
      'running',
      'queued',
    ]);
    expect([runs.reason('b1'), runs.reason('a2')]).toStrictEqual([undefined, 'machine']);
  });

  test('[WAITL-BUS-U11] machine.yaml deleted by hand: the queue of one project moves and the sandbox that waited for the machine in another project goes up', async () => {
    const { a, records, runs, machineDir, start, waitlist } = machineWorld(1);
    records.setLimit(a, 1);
    await start.execute('a1');
    await start.execute('a2');
    await start.execute('b1');
    rmSync(join(machineDir, 'machine.yaml'));
    expect(await waitlist.execute(a)).toStrictEqual({ ok: true, value: [] });
    await settle();
    expect([runs.status('a2'), runs.status('b1'), runs.reason('b1')]).toStrictEqual([
      'queued',
      'running',
      undefined,
    ]);
    expect(runs.machine()).toBeNull();
  });

  test('[WAITL-BUS-U12] a limit lowered by hand stops nothing, and the one that stops gives its place to no one past the new limit', async () => {
    const { runs, byHand, start, stop } = machineWorld(3);
    await start.execute('a1');
    await start.execute('b1');
    await start.execute('a2');
    await start.execute('b2');
    byHand.write({ tests: null, sandboxes: 1, commands: null });
    await stop.execute('a1');
    await settle();
    expect([runs.status('b1'), runs.status('a2'), runs.status('b2')]).toStrictEqual([
      'running',
      'running',
      'queued',
    ]);
    expect(runs.reason('b2')).toBe('machine');
  });
});
