import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../documents/adapters/fs.adapter';
import { DockerCliAdapter } from './docker-cli.adapter';

const roots: string[] = [];

/** O PATH do processo, de volta ao fim de cada caso (o `stop` e o `down` acham o `docker` por ele). */
const PATH = process.env.PATH;

function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-docker-cli-')));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  process.env.PATH = PATH;
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O dono de volta dos arquivos da cópia: quem roda o servidor. */
const OWNER = `${String(process.getuid?.() ?? 0)}:${String(process.getgid?.() ?? 0)}`;

/**
 * Um `docker` de mentira na pasta dada: anota os argumentos da última chamada (um por linha, em
 * `args`) e cada chamada numa linha (em `calls`); diz uma imagem no `images -q` dos projetos `img-`,
 * os containers de um projeto `ps-` (um por linha) e `arr-` (num vetor) no `ps --format json`, três
 * containers no ar (três de projetos `-loja-t1`, com o serviço) no `ps --format`, o gasto deles no `stats`, e
 * falha (dizendo `boom`) quando algum argumento tem `broken`.
 */
function fakeDocker(dir: string): void {
  const script = [
    '#!/bin/sh',
    `printf '%s\\n' "$@" > '${dir}/args'`,
    `printf '%s\\n' "$*" >> '${dir}/calls'`,
    'case "$*" in *img-*"images -q"*) printf \'sha256:abc\\n\' ;; esac',
    `case "$*" in *"-p ps-"*"ps --all"*) printf '%s\\n' '{"Name":"db","Publishers":[{"TargetPort":5432,"PublishedPort":20005},{"TargetPort":5432,"PublishedPort":20005}]}' '{"Name":"w","Publishers":null}' 'não é json' ;; esac`,
    `case "$*" in *"-p arr-"*"ps --all"*) printf '%s\\n' '[{"Name":"r","Publishers":[{"TargetPort":6379,"PublishedPort":20003},{"TargetPort":8001,"PublishedPort":0}]}]' ;; esac`,
    `case "$*" in "ps --format"*) printf '%s\\n' 'c1|loja-loja-t1|api' 'c2|infra-loja-t1|postgres' 'c4|infra-loja-t1|redis' 'c3|outro|api' ;; esac`,
    `case "$*" in "stats --no-stream"*) printf '%s\\n' 'c1|12.50%|512MiB / 31GiB' 'c2|1.5%|1.5GiB / 31GiB' 'c4|0%|0B / 31GiB' ;; esac`,
    'case "$*" in *broken*) printf boom >&2; exit 1 ;; esac',
    '',
  ].join('\n');
  writeFileSync(join(dir, 'docker'), script);
  chmodSync(join(dir, 'docker'), 0o755);
}

/** O adapter com o launcher numa pasta dada (o runtime e o script do servidor não rodam aqui). */
function adapterOf(launchers: string): DockerCliAdapter {
  return new DockerCliAdapter({
    launchers,
    runtime: '/app/verbo-ade',
    entry: '/app/server.js',
    files: (root) => new FsAdapter(root),
  });
}

/**
 * A cópia de um sandbox (com o compose da raiz e o de `infra`), as rotas dele gravadas pelo adapter
 * com os dois composes (e os serviços desligados dados), a pasta do launcher e o `docker` de mentira.
 */
function world(off: readonly string[] = []) {
  const base = folder();
  const repo = join(base, 'loja-t1');
  const sidecar = join(base, 'loja-t1.docker');
  const fake = join(base, 'fake');
  const launchers = join(base, 'bin');
  mkdirSync(join(repo, 'infra'), { recursive: true });
  mkdirSync(fake);
  writeFileSync(join(repo, 'compose.yaml'), 'services: {}\n');
  writeFileSync(join(repo, 'infra/compose.yaml'), 'services: {}\n');
  fakeDocker(fake);
  const adapter = adapterOf(launchers);
  const written = adapter.isolate(
    sidecar,
    'loja-t1',
    [
      {
        file: join(repo, 'compose.yaml'),
        rewritten: join(sidecar, '1-compose.yaml'),
        project: 'loja',
      },
      {
        file: join(repo, 'infra/compose.yaml'),
        rewritten: join(sidecar, '2-compose.yaml'),
        project: 'infra',
      },
    ],
    off,
  );
  /** O PATH de dentro do sandbox: o launcher à frente do docker de verdade. */
  const path = `${launchers}:${fake}:/usr/bin:/bin`;
  /** Repassa um comando de docker pedido na pasta dada; devolve os argumentos do docker de verdade. */
  const run = (cwd: string, args: readonly string[], env: Record<string, string> = {}) => {
    const relayed = adapter.relay(sidecar, args, cwd, { ...env, PATH: path });
    // Um repasse recusado não tem argumentos: o caso que esperava algum falha mostrando [].
    return [...((relayed.ok && relayed.value.run?.args) || [])];
  };
  const projects = () => readFileSync(join(sidecar, 'projects'), 'utf8');
  return { base, repo, sidecar, fake, launchers, path, adapter, written, run, projects };
}

/** As chamadas ao docker de mentira, em ordem alfabética (as do adapter vão em paralelo). */
function callsOf(fake: string): string[] {
  return readFileSync(join(fake, 'calls'), 'utf8').trimEnd().split('\n').toSorted();
}

/**
 * Um `docker` de mentira só para o `info`, numa pasta nova que passa a ser o PATH inteiro: anota os
 * argumentos (em `calls`) e roda o corpo dado (o que ele escreve e como sai).
 */
function infoDocker(body: string): string {
  const fake = folder();
  writeFileSync(
    join(fake, 'docker'),
    `#!/bin/sh\nprintf '%s\\n' "$*" >> '${fake}/calls'\n${body}\n`,
  );
  chmodSync(join(fake, 'docker'), 0o755);
  process.env.PATH = fake;
  return fake;
}

describe('DockerCliAdapter', () => {
  test('[DOCKER-BUS-U01] isolate writes the routes in the folder and answers with the launcher first in the PATH and the folder', () => {
    const { repo, sidecar, launchers, written } = world(['email']);
    expect(written).toStrictEqual({
      ok: true,
      value: {
        PATH: `${launchers}:\${PATH}`,
        VERBO_CONTAINERS: sidecar,
        VERBO_RUNTIME: '/app/verbo-ade',
        VERBO_ENTRY: '/app/server.js',
      },
    });
    expect(JSON.parse(readFileSync(join(sidecar, 'routes.json'), 'utf8'))).toStrictEqual({
      sandbox: 'loja-t1',
      routes: [
        {
          file: join(repo, 'compose.yaml'),
          rewritten: join(sidecar, '1-compose.yaml'),
          project: 'loja',
        },
        {
          file: join(repo, 'infra/compose.yaml'),
          rewritten: join(sidecar, '2-compose.yaml'),
          project: 'infra',
        },
      ],
      off: ['email'],
    });
  });

  test('[DOCKER-BUS-U02] what is not docker compose passes through untouched, without the launcher in the PATH, and no project is logged', () => {
    const { repo, sidecar, fake, adapter, path, run } = world();
    expect(adapter.relay(sidecar, ['version'], repo, { PATH: path, HOME: '/casa' })).toStrictEqual({
      ok: true,
      value: {
        run: { command: 'docker', args: ['version'] },
        env: { PATH: `${fake}:/usr/bin:/bin`, HOME: '/casa' },
        notice: null,
      },
    });
    expect(run(repo, ['ps', '-a', '--format', '{{.Names}}'])).toStrictEqual([
      'ps',
      '-a',
      '--format',
      '{{.Names}}',
    ]);
    expect(existsSync(join(sidecar, 'projects'))).toBe(false);
  });

  test('[DOCKER-BUS-U03] compose without -f, in the folder of a routed file, uses the copy, the folder of the project and a project of the sandbox', () => {
    const { repo, sidecar, run } = world();
    expect(run(repo, ['compose', 'up', '-d'])).toStrictEqual([
      'compose',
      '-f',
      join(sidecar, '1-compose.yaml'),
      '-p',
      'loja-loja-t1',
      '--project-directory',
      repo,
      'up',
      '-d',
    ]);
  });

  test('[DOCKER-BUS-U04] an explicit project and file give way to the copy, and the project gets the sandbox', () => {
    const { repo, sidecar, run } = world();
    expect(run(repo, ['compose', '-p', 'otel', '-f', 'infra/compose.yaml', 'up'])).toStrictEqual([
      'compose',
      '-f',
      join(sidecar, '2-compose.yaml'),
      '-p',
      'otel-loja-t1',
      '--project-directory',
      join(repo, 'infra'),
      'up',
    ]);
  });

  test('[DOCKER-BUS-U05] a file without route keeps its -f, and the project still gets the sandbox', () => {
    const { repo, run } = world();
    mkdirSync(join(repo, 'web'));
    writeFileSync(join(repo, 'web/other.yaml'), 'services: {}\n');
    expect(run(join(repo, 'web'), ['compose', '--file', 'other.yaml', 'up'])).toStrictEqual([
      'compose',
      '-f',
      'other.yaml',
      '-p',
      'web-loja-t1',
      'up',
    ]);
  });

  test('[DOCKER-BUS-U06] the options with a value (--env-file) stay with their value, before the command', () => {
    const { repo, sidecar, run } = world();
    expect(run(repo, ['compose', '--env-file', '.env.local', 'up', '-d'])).toStrictEqual([
      'compose',
      '-f',
      join(sidecar, '1-compose.yaml'),
      '-p',
      'loja-loja-t1',
      '--project-directory',
      repo,
      '--env-file',
      '.env.local',
      'up',
      '-d',
    ]);
  });

  test('[DOCKER-BUS-U07] a project that already ends with the sandbox is not suffixed twice', () => {
    const { repo, run } = world();
    expect(run(repo, ['compose', '--project-name=loja-loja-t1', 'stop']).slice(3, 5)).toStrictEqual(
      ['-p', 'loja-loja-t1'],
    );
  });

  test('[DOCKER-BUS-U08] the -f after the command (logs -f) belongs to the command', () => {
    const { repo, sidecar, run } = world();
    expect(run(repo, ['compose', 'logs', '-f', 'api'])).toStrictEqual([
      'compose',
      '-f',
      join(sidecar, '1-compose.yaml'),
      '-p',
      'loja-loja-t1',
      '--project-directory',
      repo,
      'logs',
      '-f',
      'api',
    ]);
  });

  test('[DOCKER-BUS-U09] the files of COMPOSE_FILE are routed when no -f is given', () => {
    const { base, repo, sidecar, run } = world();
    expect(
      run(base, ['compose', 'config'], { COMPOSE_FILE: `${repo}/infra/compose.yaml` }),
    ).toStrictEqual([
      'compose',
      '-f',
      join(sidecar, '2-compose.yaml'),
      '-p',
      'infra-loja-t1',
      '--project-directory',
      join(repo, 'infra'),
      'config',
    ]);
  });

  test('[DOCKER-BUS-U10] every compose project used is logged in the folder, one per line', () => {
    const { repo, run, projects } = world();
    run(repo, ['compose', 'up', '-d']);
    run(repo, ['compose', '-p', 'otel', '-f', 'infra/compose.yaml', 'up']);
    run(repo, ['ps']);
    run(repo, ['compose', 'up', '-d']);
    expect(projects()).toStrictEqual('loja-loja-t1\notel-loja-t1\nloja-loja-t1\n');
  });

  test('[DOCKER-BUS-U11] stop stops each logged project once, and keeps the containers', async () => {
    const { sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'a-loja-t1\nb-loja-t1\na-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').stop(sidecar)).toStrictEqual({
      ok: true,
      value: ['a-loja-t1', 'b-loja-t1'],
    });
    expect(callsOf(fake)).toStrictEqual(['compose -p a-loja-t1 stop', 'compose -p b-loja-t1 stop']);
  });

  test('[DOCKER-BUS-U12] without logged projects stop and down call nothing', async () => {
    const { repo, sidecar, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const adapter = adapterOf('/verbo/bin');
    expect(await adapter.stop(sidecar)).toStrictEqual({ ok: true, value: [] });
    expect(await adapter.down(sidecar, repo)).toStrictEqual({ ok: true, value: [] });
    expect(await adapter.down(join(sidecar, 'nada'), repo)).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(fake, 'calls'))).toBe(false);
  });

  test('[DOCKER-BUS-U13] a project that does not stop passes the error on, with what docker said', async () => {
    const { sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'broken-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').stop(sidecar)).toStrictEqual({
      ok: false,
      error: { code: 'docker-failed', message: 'docker compose -p broken-loja-t1 stop: boom' },
    });
  });

  test('[DOCKER-BUS-U14] down brings each project down with its volumes, then gives the copy back with an image the sandbox used', async () => {
    const { repo, sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'img-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').down(sidecar, repo)).toStrictEqual({
      ok: true,
      value: ['img-loja-t1'],
    });
    expect(readFileSync(join(fake, 'calls'), 'utf8')).toBe(
      [
        'compose -p img-loja-t1 images -q',
        'compose -p img-loja-t1 down --volumes --remove-orphans',
        `run --rm --user 0 --entrypoint chown -v ${repo}:/sandbox sha256:abc -R ${OWNER} /sandbox`,
        '',
      ].join('\n'),
    );
  });

  test('[DOCKER-BUS-U15] without an image, or without the copy, nothing is given back', async () => {
    const { base, sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'bare-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const adapter = adapterOf('/verbo/bin');
    expect(await adapter.down(sidecar, join(base, 'loja-t1'))).toStrictEqual({
      ok: true,
      value: ['bare-loja-t1'],
    });
    writeFileSync(join(sidecar, 'projects'), 'img-loja-t1\n');
    expect(await adapter.down(sidecar, join(base, 'sumiu'))).toStrictEqual({
      ok: true,
      value: ['img-loja-t1'],
    });
    expect(callsOf(fake)).toStrictEqual([
      'compose -p bare-loja-t1 down --volumes --remove-orphans',
      'compose -p bare-loja-t1 images -q',
      'compose -p img-loja-t1 down --volumes --remove-orphans',
      'compose -p img-loja-t1 images -q',
    ]);
  });

  test('[DOCKER-BUS-U16] a project that does not go down passes the error on, and nothing is given back', async () => {
    const { repo, sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'img-broken-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').down(sidecar, repo)).toStrictEqual({
      ok: false,
      error: {
        code: 'docker-failed',
        message: 'docker compose -p img-broken-loja-t1 down --volumes --remove-orphans: boom',
      },
    });
    expect(callsOf(fake)).toStrictEqual([
      'compose -p img-broken-loja-t1 down --volumes --remove-orphans',
      'compose -p img-broken-loja-t1 images -q',
    ]);
  });

  test('[DOCKER-BUS-U17] a copy that cannot be given back passes the error on', async () => {
    const { base, sidecar, fake } = world();
    const copy = join(base, 'broken-copy');
    mkdirSync(copy);
    writeFileSync(join(sidecar, 'projects'), 'img-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').down(sidecar, copy)).toStrictEqual({
      ok: false,
      error: {
        code: 'docker-failed',
        message: `docker run --rm --user 0 --entrypoint chown -v ${copy}:/sandbox sha256:abc -R ${OWNER} /sandbox: boom`,
      },
    });
  });

  test('[DOCKER-BUS-U18] a folder that cannot be made is told, and a folder without routes relays no compose', () => {
    const { base, repo, launchers } = world();
    writeFileSync(join(base, 'arquivo'), '');
    const adapter = adapterOf(launchers);
    expect(adapter.isolate(join(base, 'arquivo/docker'), 'loja-t1', [])).toStrictEqual({
      ok: false,
      error: {
        code: 'isolate-failed',
        message: `As rotas do docker do sandbox não foram gravadas: routes.json: ENOTDIR: not a directory, mkdir '${base}/arquivo/docker'`,
      },
    });
    expect(adapter.relay(join(base, 'nada'), ['compose', 'up'], repo, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'relay-failed',
        message: `O sandbox não tem as rotas do docker (${join(base, 'nada', 'routes.json')}): suba-o de novo.`,
      },
    });
  });

  test('[DOCKER-BUS-U19] published lists the host ports the containers of each project publish, once and in order', async () => {
    const { sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'ps-loja-t1\narr-loja-t1\nps-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').published(sidecar)).toStrictEqual({
      ok: true,
      value: [20003, 20005],
    });
    expect(callsOf(fake)).toStrictEqual([
      'compose -p arr-loja-t1 ps --all --format json',
      'compose -p ps-loja-t1 ps --all --format json',
    ]);
  });

  test('[DOCKER-BUS-U20] published without projects is empty, and a project that fails passes the error on', async () => {
    const { sidecar, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const adapter = adapterOf('/verbo/bin');
    expect(await adapter.published(sidecar)).toStrictEqual({ ok: true, value: [] });
    writeFileSync(join(sidecar, 'projects'), 'broken-loja-t1\n');
    expect(await adapter.published(sidecar)).toStrictEqual({
      ok: false,
      error: {
        code: 'docker-failed',
        message: 'docker compose -p broken-loja-t1 ps --all --format json: boom',
      },
    });
  });

  test('[DOCKER-BUS-U21] usage adds up what the running containers of each folder spend, and zero for a folder without any', async () => {
    const { base, sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'loja-loja-t1\ninfra-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const empty = join(base, 'vazio.docker');
    expect(await adapterOf('/verbo/bin').usage([sidecar, empty])).toStrictEqual({
      ok: true,
      value: {
        [sidecar]: { cpu: 14, memory: 512 * 1024 ** 2 + 1.5 * 1024 ** 3 },
        [empty]: { cpu: 0, memory: 0 },
      },
    });
    expect(callsOf(fake)).toStrictEqual([
      'ps --format {{.ID}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}',
      'stats --no-stream --format {{.ID}}|{{.CPUPerc}}|{{.MemUsage}} c1 c2 c4',
    ]);
  });

  test('[DOCKER-BUS-U23] running lists the services of the sandbox with a container up, once each and in order', async () => {
    const { sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'loja-loja-t1\ninfra-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').running(sidecar)).toStrictEqual({
      ok: true,
      value: ['api', 'postgres', 'redis'],
    });
  });

  test('[DOCKER-BUS-U24] halt stops only the services given, each in its own compose project', async () => {
    const { sidecar, fake } = world();
    writeFileSync(join(sidecar, 'projects'), 'loja-loja-t1\ninfra-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').halt(sidecar, ['redis', 'api', 'kafka'])).toStrictEqual({
      ok: true,
      value: ['api', 'redis'],
    });
    expect(callsOf(fake)).toStrictEqual([
      'compose -p infra-loja-t1 stop redis',
      'compose -p loja-loja-t1 stop api',
      'ps --format {{.ID}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}',
    ]);
  });

  test('[DOCKER-BUS-U25] without projects, nothing runs and nothing is stopped, and docker is not asked', async () => {
    const { sidecar, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').running(sidecar)).toStrictEqual({ ok: true, value: [] });
    expect(await adapterOf('/verbo/bin').halt(sidecar, ['api'])).toStrictEqual({
      ok: true,
      value: [],
    });
    expect(existsSync(join(fake, 'calls'))).toBe(false);
  });

  test('[DOCKER-BUS-U22] usage without projects asks docker nothing', async () => {
    const { sidecar, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await adapterOf('/verbo/bin').usage([sidecar])).toStrictEqual({
      ok: true,
      value: { [sidecar]: { cpu: 0, memory: 0 } },
    });
  });
  test('[DOCKER-BUS-U26] up leaves out the services the sandbox turned off, even named, and keeps the values of its options', () => {
    const { repo, sidecar, run } = world(['email', 'grafana']);
    expect(
      run(repo, [
        'compose',
        '--progress',
        'quiet',
        'up',
        '-d',
        '--attach',
        'email',
        '-t',
        '5',
        'postgres',
        'email',
        'redis',
        'grafana',
      ]),
    ).toStrictEqual([
      'compose',
      '-f',
      join(sidecar, '1-compose.yaml'),
      '-p',
      'loja-loja-t1',
      '--project-directory',
      repo,
      '--progress',
      'quiet',
      'up',
      '-d',
      '--attach',
      'email',
      '-t',
      '5',
      'postgres',
      'redis',
    ]);
  });

  test.each(['up', 'start', 'create', 'restart'])(
    '[DOCKER-BUS-U27] %s naming only services turned off runs nothing, and says why',
    (command) => {
      const { repo, sidecar, adapter, path } = world(['email']);
      const relayed = adapter.relay(sidecar, ['compose', command, '-d', 'email'], repo, {
        PATH: path,
      });
      expect(relayed.ok && [relayed.value.run, relayed.value.notice]).toStrictEqual([
        null,
        'docker do sandbox loja-t1: desligado neste sandbox, não sobe: email',
      ]);
    },
  );

  test('[DOCKER-BUS-U29] a turned-off service left out of a command that names others is told', () => {
    const { repo, sidecar, adapter, path } = world(['email']);
    const relayed = adapter.relay(sidecar, ['compose', 'up', 'email', 'db'], repo, { PATH: path });
    expect(relayed.ok && [relayed.value.run?.args.slice(-2), relayed.value.notice]).toStrictEqual([
      ['up', 'db'],
      'docker do sandbox loja-t1: desligado neste sandbox, fica de fora: email',
    ]);
  });

  test('[DOCKER-BUS-U28] other commands, files without route and sandboxes without services turned off keep the names', () => {
    const turnedOff = world(['email']);
    expect(
      turnedOff.run(turnedOff.repo, ['compose', 'logs', '-f', 'email']).slice(-3),
    ).toStrictEqual(['logs', '-f', 'email']);
    mkdirSync(join(turnedOff.repo, 'web'));
    writeFileSync(join(turnedOff.repo, 'web/other.yaml'), 'services: {}\n');
    expect(
      turnedOff.run(join(turnedOff.repo, 'web'), ['compose', '-f', 'other.yaml', 'up', 'email']),
    ).toStrictEqual(['compose', '-f', 'other.yaml', '-p', 'web-loja-t1', 'up', 'email']);
    const all = world();
    expect(all.run(all.repo, ['compose', 'up', '-d', 'email']).slice(-3)).toStrictEqual([
      'up',
      '-d',
      'email',
    ]);
  });

  test('[DOCKER-BUS-U30] root says where the containers keep their data, as docker info says', async () => {
    const fake = infoDocker("printf '/var/lib/docker\\n'");
    expect(await adapterOf('/verbo/bin').root()).toStrictEqual({
      ok: true,
      value: '/var/lib/docker',
    });
    expect(callsOf(fake)).toStrictEqual(['info --format {{.DockerRootDir}}']);
  });

  test('[DOCKER-BUS-U31] without docker on the machine, root is null', async () => {
    process.env.PATH = folder();
    expect(await adapterOf('/verbo/bin').root()).toStrictEqual({ ok: true, value: null });
  });

  test('[DOCKER-BUS-U32] an empty or invalid answer, or a docker that fails, is the error', async () => {
    const adapter = adapterOf('/verbo/bin');
    infoDocker("printf ''");
    expect(await adapter.root()).toStrictEqual({
      ok: false,
      error: { code: 'docker-failed', message: 'docker info: raiz inválida (vazia)' },
    });
    infoDocker("printf 'docker-root\\n'");
    expect(await adapter.root()).toStrictEqual({
      ok: false,
      error: { code: 'docker-failed', message: 'docker info: raiz inválida (docker-root)' },
    });
    infoDocker("printf 'Cannot connect to the daemon' >&2; exit 1");
    expect(await adapter.root()).toStrictEqual({
      ok: false,
      error: { code: 'docker-failed', message: 'docker info: Cannot connect to the daemon' },
    });
  });
});
