import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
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
import { GlanceService } from './glance.service';
import { HealthService } from './health.service';
import { RegisterService } from './register.service';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { RiseService } from './rise.service';
import { StopService } from './stop.service';
import { SwitchService } from './switch.service';
import { ToolsService } from './tools.service';
import { ViewService } from './view.service';

import { LookService } from './look.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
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
function world(
  setup = 0,
  answering = true,
  others: readonly string[] = [],
  recipe = RECIPE,
  limits?: LimitsRepository,
) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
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
    new LeaseService(records, table, new RecordedDocker(), new MemoryLog()),
    runs,
    limits,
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
  const create = new CreateService(
    register,
    new StartService(prepare, launch, view, new MemoryLog()),
    view,
  );
  const health = new HealthService(records, plans, table, runs);
  const tools = new ToolsService(
    new GlanceService(look, health),
    new SwitchService(
      new ChooseService(register, new SelectService(records, plans)),
      look,
      stop,
      clock,
    ),
    new RiseService(create, look, health, clock),
    stop,
  );
  return { project, record, records, runs, table, supervisor, clock, tools, git };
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
async function call(
  tools: ToolsService,
  chat: Chat,
  name: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const tool = tools.execute(chat).find((candidate) => candidate.name === name);
  return (await tool?.start(input)) ?? Promise.resolve(`sem ${name}`);
}

/** A receita com um compose (banco, inferência e um worker que depende do banco) na cópia. */
function composed(project: string, path: string): void {
  writeFileSync(join(project, '.verbo/sandbox.yaml'), `${RECIPE}compose: [compose.yaml]\n`);
  writeFileSync(
    join(path, 'compose.yaml'),
    'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n  worker:\n    image: worker\n    depends_on: [db]\n',
  );
}

/** A linha da porta que diz que a aplicação subiu, sem conferir. */
const OPEN = '- Aplicação (PORT, a que diz que a aplicação subiu): localhost:20000';
/** A mesma linha, conferida e respondendo. */
const OPEN_UP = `${OPEN} — pronto (aceita conexão)`;
/** A mesma linha, conferida e sem resposta. */
const OPEN_DOWN = `${OPEN} — sem resposta (não aceita conexão)`;

/** O fim da resposta de quem subiu com todas as portas conferidas respondendo. */
const ALL_UP = '\n\nTodos os serviços conferidos respondem: Aplicação (conexão).';

/**
 * O que a ferramenta diz da cópia, no estado dado, com as linhas dos containers (e a saúde da porta
 * que diz que a aplicação subiu, quando conferida).
 */
function answered(status: string, containers: readonly string[], open = OPEN): string {
  return [
    `Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: ${status}`,
    'Endereço: http://localhost:20000',
    'Serviços e portas:',
    open,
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
    expect(await answer).toBe(`${answered('running', [], OPEN_UP)}${ALL_UP}`);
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
        'Depois de 1 min, a aplicação ainda não está toda de pé (starting).',
        'Sem resposta: Aplicação (conexão).',
        'O motivo costuma estar no fim da saída, abaixo. Chame sandbox_start de novo para seguir esperando.',
        '',
        answered('starting', [], OPEN_DOWN),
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
        OPEN_UP,
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n') + ALL_UP,
    );
    const created = records.get('main-t1');
    expect(created.ok && created.value.path).toBe(project);
  });

  test('[TOOL1-BUS-U10] with a path, the application of another worktree of the project goes up, noted as the chat’s', async () => {
    const { project, records, supervisor, clock, tools, git } = world();
    const copy = folder();
    await git.addWorktree(project, copy, { from: 'main', branch: 'verbo/filtro' });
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
        OPEN_UP,
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n') + ALL_UP,
    );
    const created = records.get('verbo-filtro-t1');
    expect(created.ok && [created.value.path, created.value.chat]).toStrictEqual([copy, 'tarefa']);
    // Uma pasta de dentro da worktree é a mesma aplicação, já no ar: não sobe de novo.
    const spawned = supervisor.spawned.length;
    expect(await call(tools, chat, 'sandbox_start', { path: `${copy}/src` })).toBe(
      [
        'Sandbox verbo/filtro (verbo-filtro-t1), branch verbo/filtro: running',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        OPEN_UP,
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
      ].join('\n') + ALL_UP,
    );
    expect(supervisor.spawned.length).toBe(spawned);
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
      answered('preparing', [
        'Containers dos composes: db, worker',
        'Desligados (suba com services para ligar): inference',
      ]),
    );
    const saved = records.get('busca-t1');
    expect(saved.ok && saved.value.services).toStrictEqual(['worker']);
    expect(await call(tools, chat, 'sandbox_status', { lines: 0 })).toBe(
      answered(
        'running',
        [
          'Containers dos composes: db, worker',
          'Desligados (suba com services para ligar): inference',
        ],
        OPEN_UP,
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
      `${answered('running', ['Containers dos composes: db, inference, worker'], OPEN_UP)}${ALL_UP}`,
    );
    const changed = call(tools, chat, 'sandbox_start', { services: ['db'], wait: false });
    await settle();
    await clock.elapse();
    await settle();
    expect(await changed).toBe(
      answered('starting', [
        'Containers dos composes: db',
        'Desligados (suba com services para ligar): inference, worker',
      ]),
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
    expect(await back).toBe(
      answered('starting', ['Containers dos composes: db, inference, worker']),
    );
    const saved = records.get('busca-t1');
    expect(saved.ok && saved.value.services).toBeUndefined();
  });

  test('[TOOL1-BUS-U15] sandbox_start waits for the health path of the API, and says who answered and who did not', async () => {
    const api = `${RECIPE}  - env: API_PORT\n    name: API\n    health: /health\n`;
    const { project, record, table, clock, tools } = world(0, true, [], api);
    // As portas na ordem da receita: PORT, REDIS_PORT e a da API.
    table.silent.add(20002);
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
        'Depois de 1 min, a aplicação ainda não está toda de pé (starting).',
        'Prontos: Aplicação (conexão).',
        'Sem resposta: API (GET /health).',
        'O motivo costuma estar no fim da saída, abaixo. Chame sandbox_start de novo para seguir esperando.',
        '',
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: starting',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        OPEN_UP,
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
        '- API (API_PORT): localhost:20002 — sem resposta (GET /health ainda não devolve 2xx ou 3xx)',
        '',
        'Saída:',
        '```',
        '▸ pnpm install',
        '▸ pnpm dev',
        '```',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U16] sandbox_status checks the health of each port of an application that is up', async () => {
    const api = `${RECIPE}  - env: API_PORT\n    name: API\n    health: /health\n`;
    const { project, record, table, clock, tools } = world(0, true, [], api);
    const chat = chatIn(record.path, project);
    const started = call(tools, chat, 'sandbox_start', {});
    await settle();
    await clock.elapse();
    await settle();
    await started;
    table.silent.add(20002);
    expect(await call(tools, chat, 'sandbox_status', { lines: 0 })).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: running',
        'Endereço: http://localhost:20000',
        'Serviços e portas:',
        OPEN_UP,
        '- REDIS_PORT (REDIS_PORT): localhost:20001',
        '- API (API_PORT): localhost:20002 — sem resposta (GET /health ainda não devolve 2xx ou 3xx)',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U17] a sandbox still in the project queue after the time asked says its place in it', async () => {
    const { project, record, records, runs, clock, tools } = world();
    expect(records.setLimit(project, 1).ok).toBe(true);
    expect(records.put({ ...record, id: 'outra-t1', path: folder(), name: 'Outra' }).ok).toBe(true);
    runs.set('outra-t1', 'running');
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
        'Depois de 1 min, o sandbox ainda espera na fila do limite do projeto: nada subiu. Chame sandbox_start de novo para seguir esperando.',
        '',
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: queued',
        'Na fila (posição 1): o projeto já tem o limite de sandboxes no ar nesta máquina. Sobe sozinho quando um deles parar; pare outro com sandbox_stop se este for mais urgente.',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U18] sandbox_status of a sandbox waiting only for the limit of the machine says it is in the queue of the machine', async () => {
    const { project, record, runs, tools } = world();
    runs.set('outra-t1', 'queued');
    runs.set('busca-t1', 'queued');
    runs.wait('busca-t1', 'machine');
    expect(await call(tools, chatIn(record.path, project), 'sandbox_status', {})).toBe(
      [
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: queued',
        'Na fila do limite da máquina (posição 1): o projeto tem vaga, mas a máquina já tem o limite de sandboxes no ar, somando todos os projetos. Sobe sozinho quando um deles parar.',
      ].join('\n'),
    );
  });

  test('[TOOL1-BUS-U19] a sandbox still in the queue of the machine after the time asked says so, with its place among all the projects', async () => {
    const secret = folder();
    const limits = new LimitsRepository(new FsAdapter(secret));
    limits.write({ tests: null, sandboxes: 1, commands: null });
    const { project, record, records, runs, clock, tools } = world(0, true, [], RECIPE, limits);
    const other = { ...record, id: 'outra-t1', project: folder(), path: folder(), name: 'Outra' };
    expect(records.put(other).ok).toBe(true);
    runs.set('outra-t1', 'running');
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
        'Depois de 1 min, o sandbox ainda espera na fila do limite da máquina: nada subiu. Chame sandbox_start de novo para seguir esperando.',
        '',
        'Sandbox Busca por CEP (busca-t1), branch verbo/busca-t1: queued',
        'Na fila do limite da máquina (posição 1): o projeto tem vaga, mas a máquina já tem o limite de sandboxes no ar, somando todos os projetos. Sobe sozinho quando um deles parar.',
      ].join('\n'),
    );
  });
});
