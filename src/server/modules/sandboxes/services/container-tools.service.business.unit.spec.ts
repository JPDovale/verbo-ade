import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { AppsService } from './apps.service';
import { ChoiceService } from './choice.service';
import { ChooseAppsService } from './choose-apps.service';
import { ContainerToolsService } from './container-tools.service';
import { ContainersService } from './containers.service';
import { HaltService } from './halt.service';
import { LookService } from './look.service';
import { PartsService } from './parts.service';
import { PlanService } from './plan.service';
import { SelectService } from './select.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-container-tools-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um banco, a inferência (pesada) e um worker que depende do banco. */
const COMPOSE =
  'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n  worker:\n    image: worker\n    depends_on: [db]\n';

/** Um chat na pasta dada, num projeto. */
function chatIn(path: string): Chat {
  return {
    id: 'pessoa',
    title: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    project: path,
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
  };
}

/**
 * Um projeto com a receita e o compose, já com o sandbox da pasta dele (o banco e a inferência no
 * ar), e as ferramentas dos containers montadas como no servidor, para um chat na pasta do projeto.
 */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm api\nports:\n  - env: PORT\n  - env: WEB_PORT\n    name: Loja\n    run: pnpm web\ncompose: [compose.yaml]\n',
  );
  writeFileSync(join(project, 'compose.yaml'), COMPOSE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'loja',
    project,
    name: 'Loja',
    path: project,
    from: 'main',
    branch: 'main',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar: '/sandboxes/loja.docker',
  };
  records.put(record);
  const docker = new RecordedMock();
  docker.up['/sandboxes/loja.docker'] = ['db', 'inference'];
  const runs = new RunsRepository();
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const select = new SelectService(records, plans);
  const service = new ContainerToolsService(
    new LookService(records, runs, new ViewService(runs), plans),
    new PartsService(
      new ContainersService(records, plans, docker),
      new AppsService(records, plans),
    ),
    new ChoiceService(select, new ChooseAppsService(records, plans)),
    new HaltService(records, docker),
  );
  return { project, records, docker, service, tools: service.execute(chatIn(project)) };
}

/** Roda a ferramenta do nome dado com a entrada dada. */
async function run(tools: ReturnType<typeof world>['tools'], name: string, input: object) {
  const tool = tools.find((one) => one.name === name);
  return await tool?.start({ ...input });
}

describe('ContainerToolsService', () => {
  test('[CTOOLS-BUS-U01] gives the tools to choose and to stop services, and none outside a project', () => {
    expect(world().tools.map(({ name }) => name)).toStrictEqual([
      'sandbox_select_services',
      'sandbox_stop_services',
    ]);
    const { project: _project, ...outside } = chatIn('/repos/loja');
    expect(world().service.execute(outside)).toStrictEqual([]);
  });

  test('[CTOOLS-BUS-U02] choosing services saves them for the next start and stops nothing', async () => {
    const { records, docker, tools } = world();
    expect(await run(tools, 'sandbox_select_services', { services: ['worker'] })).toBe(
      [
        'Serviços dos composes:',
        '- db: no ar, sobe na próxima (dependência)',
        '- inference: no ar, não sobe na próxima',
        '- worker: parado, sobe na próxima',
        '',
        'Partes da aplicação com comando próprio:',
        '- WEB_PORT (Loja): sobe na próxima',
      ].join('\n'),
    );
    const saved = records.get('loja');
    expect(saved.ok && saved.value.services).toStrictEqual(['worker']);
    expect(docker.halted).toStrictEqual([]);
  });

  test('[CTOOLS-BUS-U03] all services undoes the choice; a name no compose has is refused', async () => {
    const { records, tools } = world();
    await run(tools, 'sandbox_select_services', { services: ['worker'] });
    await run(tools, 'sandbox_select_services', { allServices: true });
    const saved = records.get('loja');
    expect(saved.ok && saved.value.services).toBe(undefined);
    expect(await run(tools, 'sandbox_select_services', { services: ['redis'] })).toBe(
      'redis: não está nos composes da receita. Os serviços: db, inference, worker.',
    );
  });

  test('[CTOOLS-BUS-U04] stopping services stops only those, and says which were up', async () => {
    const { docker, tools } = world();
    expect(await run(tools, 'sandbox_stop_services', { services: ['inference'] })).toBe(
      [
        'Parados: inference.',
        '',
        'Serviços dos composes:',
        '- db: no ar, sobe na próxima',
        '- inference: parado, sobe na próxima',
        '- worker: parado, sobe na próxima',
        '',
        'Partes da aplicação com comando próprio:',
        '- WEB_PORT (Loja): sobe na próxima',
      ].join('\n'),
    );
    expect(docker.up['/sandboxes/loja.docker']).toStrictEqual(['db']);
    expect(await run(tools, 'sandbox_stop_services', { services: ['worker'] })).toBe(
      [
        'Nenhum desses serviços estava no ar.',
        '',
        'Serviços dos composes:',
        '- db: no ar, sobe na próxima',
        '- inference: parado, sobe na próxima',
        '- worker: parado, sobe na próxima',
        '',
        'Partes da aplicação com comando próprio:',
        '- WEB_PORT (Loja): sobe na próxima',
      ].join('\n'),
    );
  });

  test('[CTOOLS-BUS-U05] a folder without a sandbox says so', async () => {
    const { tools } = world();
    expect(
      await run(tools, 'sandbox_stop_services', { path: '/repos/outra', services: ['db'] }),
    ).toBe('Esta pasta ainda não tem um sandbox: suba a aplicação com sandbox_start.');
  });

  test('[CTOOLS-BUS-U06] choosing the parts of the application saves them and keeps the services as they were', async () => {
    const { records, tools } = world();
    await run(tools, 'sandbox_select_services', { services: ['worker'] });
    expect(await run(tools, 'sandbox_select_services', { apps: [], allServices: false })).toBe(
      [
        'Serviços dos composes:',
        '- db: no ar, sobe na próxima (dependência)',
        '- inference: no ar, não sobe na próxima',
        '- worker: parado, sobe na próxima',
        '',
        'Partes da aplicação com comando próprio:',
        '- WEB_PORT (Loja): não sobe na próxima',
      ].join('\n'),
    );
    const saved = records.get('loja');
    expect(saved.ok && [saved.value.services, saved.value.apps]).toStrictEqual([['worker'], []]);
    await run(tools, 'sandbox_select_services', { allApps: true });
    const back = records.get('loja');
    expect(back.ok && back.value.apps).toBe(undefined);
  });
});
