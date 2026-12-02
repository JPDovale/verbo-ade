import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/docker/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ChooseService } from './choose.service';
import { SelectService } from './select.service';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { CreateService } from './create.service';
import { RegisterService } from './register.service';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { RiseService } from './rise.service';
import { StopService } from './stop.service';
import { SwitchService } from './switch.service';
import { ToolsService } from './tools.service';
import { ViewService } from './view.service';

import { LookService } from './look.service';
const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-tools-'));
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

const RECIPE =
  'version: 1\nsetup: [pnpm install]\nrun: pnpm dev\nports:\n  - env: PORT\n    name: Aplicação\n    open: true\n  - env: REDIS_PORT\n';

/**
 * Os sandboxes montados como no servidor (`sandboxing`), com a cópia de uma tarefa gravada (sem
 * portas ainda) e a receita do projeto: o `pnpm install` termina sozinho (com o código de `setup`),
 * e a aplicação responde na hora (ou nunca, com `answering` falso); o git conhece também os
 * repositórios `others`.
 */
function world(setup = 0, answering = true, others: readonly string[] = []) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), RECIPE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const table = new TableMock([], answering);
  const supervisor = new ScriptedMock({ 'pnpm install': setup });
  const docker = new RecordedDocker();
  const clock = new FixedMock();
  const view = new ViewService(runs);
  const compose = new YamlAdapter();
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const launch = new LaunchService(records, runs, stage, new RunService(runs, supervisor, table));
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, new RecordedDocker()),
    runs,
  );
  const record: SandboxRecord = {
    id: 'busca-t1',
    project,
    name: 'Busca por CEP',
    path: folder(),
    from: 'main',
    branch: 'verbo/busca-t1',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
    kind: 'task',
  };
  records.put(record);
  // O projeto também é um repositório: a pasta dele ganha um sandbox na hora em que sobe.
  const git = new FixedGit([project, ...others], 'Ana', { all: ['main'], current: 'main' });
  const register = new RegisterService(records, git, new FsAdapter(folder()), clock);
  const look = new LookService(records, runs, view, plans);
  const stop = new StopService(records, runs, view, docker);
  const create = new CreateService(register, new StartService(prepare, launch, view), view);
  const tools = new ToolsService(
    look,
    new SwitchService(
      new ChooseService(register, new SelectService(records, plans)),
      look,
      stop,
      clock,
    ),
    new RiseService(create, look, clock),
    stop,
  );
  return { project, record, records, runs, supervisor, clock, tools, git };
}

/** Um chat do projeto, fora da cópia de uma tarefa. */
function outside(project: string): Chat {
  return {
    id: 'tarefa',
    title: '',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'medium',
      permissionMode: 'auto',
      allowedTools: [],
      disallowedTools: [],
    },
    createdAt: '2026-11-26T12:00:00.000Z',
    project,
  };
}

/** Um chat da tarefa, trabalhando na cópia dada. */
function chatIn(path: string, project: string): Chat {
  return { ...outside(project), worktree: { path, branch: 'verbo/busca-t1', from: 'main' } };
}

/** A ferramenta de nome dado, chamada com a entrada dada. */
function call(
  tools: ToolsService,
  chat: Chat,
  name: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const tool = tools.execute(chat).find((candidate) => candidate.name === name);
  return tool?.start(input) ?? Promise.resolve(`sem ${name}`);
}

/** A receita com um compose (banco, inferência e um worker que depende do banco) na cópia. */
function composed(project: string, path: string): void {
  writeFileSync(join(project, '.verbo/sandbox.yaml'), `${RECIPE}compose: [compose.yaml]\n`);
  writeFileSync(
    join(path, 'compose.yaml'),
    'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n  worker:\n    image: worker\n    depends_on: [db]\n',
  );
}

/** O que a ferramenta diz da cópia, no estado dado, com as linhas dos containers. */
function answered(status: string, ...containers: string[]): string {
  return [
    `Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: ${status}`,
    'Endereço: http://localhost:20000',
    'Serviços e portas:',
    '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
    '- REDIS_PORT (REDIS_PORT): localhost:20001',
    ...containers,
  ].join('\n');
}

describe('ToolsService (sandboxes)', () => {
  test('[TOOL1-BUS-U01] a chat outside a project gets no sandbox tools', () => {
    const { project, tools } = world();
    expect(tools.execute({ ...outside(project), project: undefined })).toStrictEqual([]);
    expect(tools.execute(outside(project)).map((tool) => tool.name)).toStrictEqual([
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
  });

  test('[TOOL1-BUS-U02] a chat in the task copy gets sandbox_start, sandbox_status and sandbox_stop', () => {
    const { project, record, tools } = world();
    expect(tools.execute(chatIn(record.path, project)).map((tool) => tool.name)).toStrictEqual([
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
  });

  test('[TOOL1-BUS-U03] sandbox_start runs the setup, waits for the application and gives the address and the ports', async () => {
    const { project, record, runs, supervisor, clock, tools } = world();
    const answer = call(tools, chatIn(record.path, project), 'sandbox_start', {});
    await settle();
    await clock.elapse();
    await settle();
    expect(await answer).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: running',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n'),
    );
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      'pnpm install',
      'pnpm dev',
    ]);
    expect(runs.status('busca-t1')).toBe('running');
    expect(clock.sleeps).toStrictEqual([2000]);
  });

  test('[TOOL1-BUS-U04] a setup that fails comes back as failed, with the end of the output', async () => {
    const { project, record, runs, clock, tools } = world(1);
    const answer = call(tools, chatIn(record.path, project), 'sandbox_start', {});
    await settle();
    runs.append('busca-t1', 'ERR_PNPM_NO_LOCKFILE\n');
    await clock.elapse();
    await settle();
    expect(await answer).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: failed',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
        'Erro: O passo "pnpm install" saiu com o código 1.',
        '',
        'Saída:',
        '```',
        `${runs.log('busca-t1').replace(/\n$/, '')}`,
        '```',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U05] without wait, sandbox_start only asks it up and tells how it is now', async () => {
    const { project, record, clock, tools } = world();
    expect(await call(tools, chatIn(record.path, project), 'sandbox_start', { wait: false })).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: preparing',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n'),
    );
    expect(clock.sleeps).toStrictEqual([]);
  });

  test('[TOOL1-BUS-U06] an application that never answers ends the wait after the time asked', async () => {
    const { project, record, clock, tools } = world(0, false);
    const answer = call(tools, chatIn(record.path, project), 'sandbox_start', {
      timeoutMinutes: 1,
    });
    await settle();
    await Array.from({ length: 30 }).reduce<Promise<void>>(
      (previous) => previous.then(() => clock.elapse()).then(settle),
      Promise.resolve(),
    );
    expect(await answer).toBe(
      [
        'A aplicação ainda não respondeu depois de 1 min.',
        '',
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: starting',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
        '',
        'Saída:',
        '```',
        '▸ pnpm install',
        '▸ pnpm dev',
        '```',
      ].join('\n'),
    );
    expect(clock.sleeps.length).toBe(30);
  });

  test('[TOOL1-BUS-U07] sandbox_status tells how it is, with as many lines of the output as asked', async () => {
    const { project, record, runs, tools } = world();
    runs.append('busca-t1', 'um\ndois\ntrês\n');
    const chat = chatIn(record.path, project);
    expect(await call(tools, chat, 'sandbox_status', { lines: 2 })).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: stopped',
        '',
        'Saída:',
        '```',
        'dois',
        'três',
        '```',
      ].join('\n'),
    );
    expect(await call(tools, chat, 'sandbox_status', { lines: 0 })).toBe(
      'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: stopped',
    );
  });

  test('[TOOL1-BUS-U08] sandbox_stop stops the application, and the ports stay with the copy', async () => {
    const { project, record, clock, tools } = world();
    const chat = chatIn(record.path, project);
    const started = call(tools, chat, 'sandbox_start', {});
    await settle();
    await clock.elapse();
    await settle();
    await started;
    expect(await call(tools, chat, 'sandbox_stop', {})).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: stopped',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U09] a chat in the project folder starts the application right there, without a copy', async () => {
    const { project, records, clock, tools } = world();
    const chat = outside(project);
    expect(await call(tools, chat, 'sandbox_status', {})).toBe(
      'Esta pasta ainda não tem um sandbox: suba a aplicação com sandbox_start.',
    );
    const answer = call(tools, chat, 'sandbox_start', {});
    await settle();
    await clock.elapse();
    await settle();
    expect(await answer).toBe(
      [
        'Sandbox main (main-t1), branch main: running',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n'),
    );
    const created = records.get('main-t1');
    expect(created.ok && created.value.path).toBe(project);
  });

  test('[TOOL1-BUS-U10] with a path, the application of another worktree of the project goes up, noted as the chat’s', async () => {
    const { project, records, clock, tools, git } = world();
    const copy = folder();
    git.addWorktree(project, copy, { from: 'main', branch: 'verbo/filtro' });
    const chat = outside(project);
    const answer = call(tools, chat, 'sandbox_start', { path: copy });
    await settle();
    await clock.elapse();
    await settle();
    expect(await answer).toBe(
      [
        'Sandbox verbo/filtro (verbo-filtro-t1), branch verbo/filtro: running',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n'),
    );
    const created = records.get('verbo-filtro-t1');
    expect(created.ok && [created.value.path, created.value.chat]).toStrictEqual([copy, 'tarefa']);
    // Uma pasta de dentro da worktree é a mesma aplicação, já no ar.
    expect(await call(tools, chat, 'sandbox_start', { path: `${copy}/src` })).toBe(
      [
        'Sandbox verbo/filtro (verbo-filtro-t1), branch verbo/filtro: running',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000',
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U11] a path of another repository, or of no repository, is refused', async () => {
    const other = folder();
    const { project, tools } = world(0, true, [other]);
    const chat = outside(project);
    expect(await call(tools, chat, 'sandbox_start', { path: other })).toBe(
      `${other} é de outro repositório (${other}): o sandbox só sobe worktrees do projeto deste chat (${project}).`,
    );
    expect(await call(tools, chat, 'sandbox_start', { path: '/fora' })).toBe(
      '/fora não é a pasta de um repositório git: /fora não está num repositório git.',
    );
  });

  test('[TOOL1-BUS-U12] with services, only those and what they depend on go up, the choice is saved and the answer lists the containers', async () => {
    const { project, record, records, tools } = world();
    composed(project, record.path);
    const chat = chatIn(record.path, project);
    expect(await call(tools, chat, 'sandbox_start', { services: ['worker'], wait: false })).toBe(
      answered(
        'preparing',
        'Containers dos composes: db, worker',
        'Desligados (suba com services para ligar): inference',
      ),
    );
    const saved = records.get('busca-t1');
    expect(saved.ok && saved.value.services).toStrictEqual(['worker']);
    expect(await call(tools, chat, 'sandbox_status', { lines: 0 })).toBe(
      answered(
        'starting',
        'Containers dos composes: db, worker',
        'Desligados (suba com services para ligar): inference',
      ),
    );
  });

  test('[TOOL1-BUS-U13] a service the composes do not have is refused before anything goes up', async () => {
    const { project, record, supervisor, tools } = world();
    composed(project, record.path);
    expect(
      await call(tools, chatIn(record.path, project), 'sandbox_start', { services: ['redis'] }),
    ).toBe('redis: não está nos composes da receita. Os serviços: db, inference, worker.');
    expect(supervisor.spawned).toStrictEqual([]);
  });

  test('[TOOL1-BUS-U14] changing the services with the application up stops it and starts it again; allServices turns every one back on', async () => {
    const { project, record, records, supervisor, clock, tools } = world();
    composed(project, record.path);
    const chat = chatIn(record.path, project);
    const started = call(tools, chat, 'sandbox_start', {});
    await settle();
    await clock.elapse();
    await settle();
    expect(await started).toBe(
      answered('running', 'Containers dos composes: db, inference, worker'),
    );
    const changed = call(tools, chat, 'sandbox_start', { services: ['db'], wait: false });
    await settle();
    await clock.elapse();
    await settle();
    expect(await changed).toBe(
      answered(
        'starting',
        'Containers dos composes: db',
        'Desligados (suba com services para ligar): inference, worker',
      ),
    );
    expect(supervisor.spawned.map((spawned) => [spawned.script, spawned.stopped])).toStrictEqual([
      ['pnpm install', false],
      ['pnpm dev', true],
      ['pnpm dev', false],
    ]);
    const back = call(tools, chat, 'sandbox_start', { allServices: true, wait: false });
    await settle();
    await clock.elapse();
    await settle();
    expect(await back).toBe(answered('starting', 'Containers dos composes: db, inference, worker'));
    const saved = records.get('busca-t1');
    expect(saved.ok && saved.value.services).toBeUndefined();
  });
});
