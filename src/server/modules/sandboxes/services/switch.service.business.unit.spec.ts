import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ChooseService } from './choose.service';
import { SelectService } from './select.service';
import { LookService } from './look.service';
import { PlanService } from './plan.service';
import { RegisterService } from './register.service';
import { StopService } from './stop.service';
import { SwitchService } from './switch.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-switch-'));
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
 * A cópia de uma tarefa com a receita e um compose (banco e inferência), os registros e a troca
 * montada como no servidor; o relógio só anda quando a spec manda.
 */
function world() {
  const project = folder();
  const path = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\ncompose: [compose.yaml]\n',
  );
  writeFileSync(
    join(path, 'compose.yaml'),
    'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n',
  );
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca-t1',
    project,
    name: 'Busca',
    path,
    from: 'main',
    branch: 'verbo/busca-t1',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
    kind: 'task',
  };
  records.put(record);
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const git = new FixedGit([project], 'Ana', { all: ['main'], current: 'main' });
  const register = new RegisterService(records, git, new FsAdapter(folder()), new FixedMock());
  const docker = new RecordedMock();
  const clock = new FixedMock();
  const look = new LookService(records, runs, view, plans);
  const stop = new StopService(records, runs, view, docker);
  const change = new SwitchService(
    new ChooseService(register, new SelectService(records, plans)),
    look,
    stop,
    clock,
  );
  return { path, record, records, runs, docker, clock, change };
}

describe('SwitchService', () => {
  test('[SWTCH-BUS-U01] a stopped sandbox only saves the choice: nothing is stopped', async () => {
    const { path, record, docker, change } = world();
    expect(await change.execute(path, ['db'])).toStrictEqual({
      ok: true,
      value: { ...record, services: ['db'] },
    });
    expect(docker.stopped).toStrictEqual([]);
  });

  test('[SWTCH-BUS-U02] a new choice with the application up stops it and waits for the stop to be served', async () => {
    const { path, record, runs, docker, clock, change } = world();
    runs.set('busca-t1', 'running');
    const changed = change.execute(path, ['db']);
    await settle();
    expect(runs.status('busca-t1')).toBe('stopping');
    expect(docker.stopped).toStrictEqual([`${path}.docker`]);
    // A subida atende o pedido de parar entre um passo e outro.
    runs.set('busca-t1', 'stopped');
    await clock.elapse();
    expect(await changed).toStrictEqual({ ok: true, value: { ...record, services: ['db'] } });
    expect(clock.sleeps).toStrictEqual([2000]);
  });

  test('[SWTCH-BUS-U03] the same choice with the application up leaves it as it is', async () => {
    const { path, record, records, runs, docker, change } = world();
    records.put({ ...record, services: ['db'] });
    runs.set('busca-t1', 'running');
    expect(await change.execute(path, ['db'])).toStrictEqual({
      ok: true,
      value: { ...record, services: ['db'] },
    });
    expect(runs.status('busca-t1')).toBe('running');
    expect(docker.stopped).toStrictEqual([]);
  });

  test('[SWTCH-BUS-U04] an application that does not stop within a minute is reported', async () => {
    const { path, runs, clock, change } = world();
    runs.set('busca-t1', 'running');
    const changed = change.execute(path, ['db']);
    await settle();
    await Array.from({ length: 30 }).reduce<Promise<void>>(
      (previous) => previous.then(() => clock.elapse()).then(settle),
      Promise.resolve(),
    );
    expect(await changed).toStrictEqual({
      ok: false,
      error: {
        code: 'not-stopped',
        message: 'A aplicação não parou para subir com os serviços novos: veja sandbox_status.',
      },
    });
    expect(clock.sleeps.length).toBe(30);
  });

  test('[SWTCH-BUS-U05] a service the composes do not have is refused, and nothing stops', async () => {
    const { path, runs, docker, change } = world();
    runs.set('busca-t1', 'running');
    expect(await change.execute(path, ['redis'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-service',
        message: 'redis: não está nos composes da receita. Os serviços: db, inference.',
      },
    });
    expect(runs.status('busca-t1')).toBe('running');
    expect(docker.stopped).toStrictEqual([]);
  });
});
