import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DockerCliAdapter } from '../../../shared/providers/containers/adapters/docker-cli.adapter';
import { RecordedMock as RecordedProcesses } from '../../../shared/providers/processes/mocks/recorded.mock';
import { RelayService } from './relay.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Um sandbox como o do BravoCop: a cópia com os dois composes da API (o de sempre e o da
 * observabilidade), as rotas deles gravadas pelo adapter (com o `email` desligado), o launcher à
 * frente no PATH e o serviço com os processos de mentira (que saem com o código dado).
 */
function world(code = 0, missing = false) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-relay-')));
  roots.push(base);
  const repo = join(base, 'bravocop-t1');
  const api = join(repo, 'apps/bravocop-api');
  const sidecar = join(base, 'bravocop-t1.docker');
  const launchers = join(base, 'bin');
  mkdirSync(api, { recursive: true });
  writeFileSync(join(api, 'docker-compose.yml'), 'services: {}\n');
  writeFileSync(join(api, 'docker-compose.observability.yml'), 'services: {}\n');
  const containers = new DockerCliAdapter({
    launchers,
    runtime: '/app/verbo-ade',
    entry: '/app/server.js',
    files: (root) => new FsAdapter(root),
  });
  containers.isolate(
    sidecar,
    'bravocop-t1',
    [
      {
        file: join(api, 'docker-compose.yml'),
        rewritten: join(sidecar, '1-docker-compose.yml'),
        project: 'bravocop-api',
      },
      {
        file: join(api, 'docker-compose.observability.yml'),
        rewritten: join(sidecar, '2-docker-compose.observability.yml'),
        project: 'bravocop-api',
      },
    ],
    ['email'],
  );
  const processes = new RecordedProcesses(code, missing);
  const relay = new RelayService(containers, processes);
  const warned: string[] = [];
  const env = { PATH: `${launchers}:/usr/bin:/bin`, COMPOSE_PROJECT_NAME: 'verbo-bravocop-t1' };
  /** O comando pedido na pasta dada, como o launcher o repassa; devolve o código de saída. */
  const call = (cwd: string, args: readonly string[]) =>
    relay.execute({ folder: sidecar, args, cwd, env }, (text) => warned.push(text));
  return { repo, api, sidecar, processes, warned, call };
}

describe('RelayService', () => {
  test('[RELA0-BUS-U01] the compose -f … up -d --no-deps of the workers goes to the copy and the project of the sandbox, without the services turned off', async () => {
    const { repo, api, sidecar, processes, warned, call } = world();
    const args = [
      'compose',
      '-f',
      join(repo, 'apps/bravocop-api/docker-compose.yml'),
      '--progress',
      'quiet',
      'up',
      '-d',
      '--no-deps',
      'content-worker',
      'email',
    ];
    expect(await call(repo, args)).toBe(0);
    expect(processes.attached).toStrictEqual([
      {
        command: 'docker',
        args: [
          'compose',
          '-f',
          join(sidecar, '1-docker-compose.yml'),
          '-p',
          'bravocop-api-bravocop-t1',
          '--project-directory',
          api,
          '--progress',
          'quiet',
          'up',
          '-d',
          '--no-deps',
          'content-worker',
        ],
        env: { PATH: '/usr/bin:/bin', COMPOSE_PROJECT_NAME: 'verbo-bravocop-t1' },
        cwd: repo,
      },
    ]);
    expect(warned).toStrictEqual([
      'docker do sandbox bravocop-t1: desligado neste sandbox, fica de fora: email',
    ]);
  });

  test('[RELA0-BUS-U02] the -p brave-observability of the API gets the sandbox, with the copy of the observability compose', async () => {
    const { api, sidecar, processes, warned, call } = world();
    const args = [
      'compose',
      '-p',
      'brave-observability',
      '-f',
      'docker-compose.observability.yml',
      'ps',
      '--services',
      '--status',
      'running',
    ];
    expect(await call(api, args)).toBe(0);
    expect(processes.attached.map((attached) => attached.args)).toStrictEqual([
      [
        'compose',
        '-f',
        join(sidecar, '2-docker-compose.observability.yml'),
        '-p',
        'brave-observability-bravocop-t1',
        '--project-directory',
        api,
        'ps',
        '--services',
        '--status',
        'running',
      ],
    ]);
    expect(warned).toStrictEqual([]);
  });

  test('[RELA0-BUS-U03] the compose exec postgres of the database reset, without -f, finds the compose of the folder and goes to its copy', async () => {
    const { api, sidecar, processes, call } = world();
    expect(await call(api, ['compose', 'exec', '-T', 'postgres', 'pg_isready', '-U', 'app'])).toBe(
      0,
    );
    expect(processes.attached.map((attached) => [attached.args, attached.cwd])).toStrictEqual([
      [
        [
          'compose',
          '-f',
          join(sidecar, '1-docker-compose.yml'),
          '-p',
          'bravocop-api-bravocop-t1',
          '--project-directory',
          api,
          'exec',
          '-T',
          'postgres',
          'pg_isready',
          '-U',
          'app',
        ],
        api,
      ],
    ]);
  });

  test('[RELA0-BUS-U04] the exit code of docker is the one of the command, and naming only services turned off runs nothing', async () => {
    const failing = world(3);
    expect(await failing.call(failing.api, ['compose', 'stop'])).toBe(3);
    const off = world();
    expect(await off.call(off.api, ['compose', 'up', '-d', 'email'])).toBe(0);
    expect(off.processes.attached).toStrictEqual([]);
    expect(off.warned).toStrictEqual([
      'docker do sandbox bravocop-t1: desligado neste sandbox, não sobe: email',
    ]);
  });

  test('[RELA0-BUS-U05] a docker that does not run, or a sandbox without routes, answers 127 and says why', async () => {
    const missing = world(0, true);
    expect(await missing.call(missing.api, ['ps'])).toBe(127);
    expect(missing.warned).toStrictEqual(['docker não rodou']);
    const { repo, warned, call } = world();
    rmSync(join(`${repo}.docker`, 'routes.json'));
    expect(await call(repo, ['compose', 'up'])).toBe(127);
    expect(warned).toStrictEqual([
      `O sandbox não tem as rotas do docker (${join(`${repo}.docker`, 'routes.json')}): suba-o de novo.`,
    ]);
  });
});
