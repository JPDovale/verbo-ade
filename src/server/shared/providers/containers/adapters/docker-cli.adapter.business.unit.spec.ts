import { execFileSync, spawnSync } from 'node:child_process';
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

/**
 * A cópia de um sandbox (com o compose da raiz e o de `infra`), o `docker` dele gravado pelo adapter
 * com as rotas dos dois composes (e os serviços desligados dados), e o `docker` de mentira.
 */
function world(off: readonly string[] = []) {
  const base = folder();
  const repo = join(base, 'loja-t1');
  const shim = join(base, 'loja-t1.docker');
  const fake = join(base, 'fake');
  mkdirSync(join(repo, 'infra'), { recursive: true });
  mkdirSync(fake);
  writeFileSync(join(repo, 'compose.yaml'), 'services: {}\n');
  writeFileSync(join(repo, 'infra/compose.yaml'), 'services: {}\n');
  fakeDocker(fake);
  const written = new DockerCliAdapter().shim(
    shim,
    'loja-t1',
    [
      {
        file: join(repo, 'compose.yaml'),
        rewritten: join(shim, '1-compose.yaml'),
        project: 'loja',
      },
      {
        file: join(repo, 'infra/compose.yaml'),
        rewritten: join(shim, '2-compose.yaml'),
        project: 'infra',
      },
    ],
    off,
  );
  /** Roda o `docker` do sandbox na pasta dada; devolve os argumentos que o docker de verdade recebeu. */
  const run = (cwd: string, args: readonly string[], env: Record<string, string> = {}) => {
    execFileSync(join(shim, 'docker'), args, {
      cwd,
      env: { ...env, PATH: `${shim}:${fake}:/usr/bin:/bin` },
    });
    return readFileSync(join(fake, 'args'), 'utf8').trimEnd().split('\n');
  };
  const projects = () => readFileSync(join(shim, 'projects'), 'utf8');
  return { base, repo, shim, fake, written, run, projects };
}

/** As chamadas ao docker de mentira, em ordem alfabética (as do adapter vão em paralelo). */
function callsOf(fake: string): string[] {
  return readFileSync(join(fake, 'calls'), 'utf8').trimEnd().split('\n').toSorted();
}

describe('DockerCliAdapter', () => {
  test('[CLI-BUS-U01] writes an executable docker in the folder and answers with the folder', () => {
    const { shim, written } = world();
    expect(written).toStrictEqual({ ok: true, value: shim });
    expect(execFileSync('/bin/sh', ['-c', `test -x '${shim}/docker' && echo sim`]).toString()).toBe(
      'sim\n',
    );
  });

  test('[CLI-BUS-U02] what is not docker compose passes through untouched, and no project is logged', () => {
    const { repo, shim, run } = world();
    expect(run(repo, ['ps', '-a', '--format', '{{.Names}}'])).toStrictEqual([
      'ps',
      '-a',
      '--format',
      '{{.Names}}',
    ]);
    expect(existsSync(join(shim, 'projects'))).toBe(false);
  });

  test('[CLI-BUS-U03] compose without -f, in the folder of a routed file, uses the copy, the folder of the project and a project of the sandbox', () => {
    const { repo, shim, run } = world();
    expect(run(repo, ['compose', 'up', '-d'])).toStrictEqual([
      'compose',
      '-f',
      join(shim, '1-compose.yaml'),
      '-p',
      'loja-loja-t1',
      '--project-directory',
      repo,
      'up',
      '-d',
    ]);
  });

  test('[CLI-BUS-U04] an explicit project and file give way to the copy, and the project gets the sandbox', () => {
    const { repo, shim, run } = world();
    expect(run(repo, ['compose', '-p', 'otel', '-f', 'infra/compose.yaml', 'up'])).toStrictEqual([
      'compose',
      '-f',
      join(shim, '2-compose.yaml'),
      '-p',
      'otel-loja-t1',
      '--project-directory',
      join(repo, 'infra'),
      'up',
    ]);
  });

  test('[CLI-BUS-U05] a file without route keeps its -f, and the project still gets the sandbox', () => {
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

  test('[CLI-BUS-U06] the options with a value (--env-file) stay with their value, before the command', () => {
    const { repo, shim, run } = world();
    expect(run(repo, ['compose', '--env-file', '.env.local', 'up', '-d'])).toStrictEqual([
      'compose',
      '-f',
      join(shim, '1-compose.yaml'),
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

  test('[CLI-BUS-U07] a project that already ends with the sandbox is not suffixed twice', () => {
    const { repo, run } = world();
    expect(run(repo, ['compose', '--project-name=loja-loja-t1', 'stop']).slice(3, 5)).toStrictEqual(
      ['-p', 'loja-loja-t1'],
    );
  });

  test('[CLI-BUS-U08] the -f after the command (logs -f) belongs to the command', () => {
    const { repo, shim, run } = world();
    expect(run(repo, ['compose', 'logs', '-f', 'api'])).toStrictEqual([
      'compose',
      '-f',
      join(shim, '1-compose.yaml'),
      '-p',
      'loja-loja-t1',
      '--project-directory',
      repo,
      'logs',
      '-f',
      'api',
    ]);
  });

  test('[CLI-BUS-U09] the files of COMPOSE_FILE are routed when no -f is given', () => {
    const { base, repo, shim, run } = world();
    expect(
      run(base, ['compose', 'config'], { COMPOSE_FILE: `${repo}/infra/compose.yaml` }),
    ).toStrictEqual([
      'compose',
      '-f',
      join(shim, '2-compose.yaml'),
      '-p',
      'infra-loja-t1',
      '--project-directory',
      join(repo, 'infra'),
      'config',
    ]);
  });

  test('[CLI-BUS-U10] every compose project used is logged in the folder, one per line', () => {
    const { repo, run, projects } = world();
    run(repo, ['compose', 'up', '-d']);
    run(repo, ['compose', '-p', 'otel', '-f', 'infra/compose.yaml', 'up']);
    run(repo, ['ps']);
    run(repo, ['compose', 'up', '-d']);
    expect(projects()).toStrictEqual('loja-loja-t1\notel-loja-t1\nloja-loja-t1\n');
  });

  test('[CLI-BUS-U11] stop stops each logged project once, and keeps the containers', async () => {
    const { shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'a-loja-t1\nb-loja-t1\na-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().stop(shim)).toStrictEqual({
      ok: true,
      value: ['a-loja-t1', 'b-loja-t1'],
    });
    expect(callsOf(fake)).toStrictEqual(['compose -p a-loja-t1 stop', 'compose -p b-loja-t1 stop']);
  });

  test('[CLI-BUS-U12] without logged projects stop and down call nothing', async () => {
    const { repo, shim, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const adapter = new DockerCliAdapter();
    expect(await adapter.stop(shim)).toStrictEqual({ ok: true, value: [] });
    expect(await adapter.down(shim, repo)).toStrictEqual({ ok: true, value: [] });
    expect(await adapter.down(join(shim, 'nada'), repo)).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(fake, 'calls'))).toBe(false);
  });

  test('[CLI-BUS-U13] a project that does not stop passes the error on, with what docker said', async () => {
    const { shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'broken-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().stop(shim)).toStrictEqual({
      ok: false,
      error: { code: 'docker-failed', message: 'docker compose -p broken-loja-t1 stop: boom' },
    });
  });

  test('[CLI-BUS-U14] down brings each project down with its volumes, then gives the copy back with an image the sandbox used', async () => {
    const { repo, shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'img-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().down(shim, repo)).toStrictEqual({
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

  test('[CLI-BUS-U15] without an image, or without the copy, nothing is given back', async () => {
    const { base, shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'bare-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const adapter = new DockerCliAdapter();
    expect(await adapter.down(shim, join(base, 'loja-t1'))).toStrictEqual({
      ok: true,
      value: ['bare-loja-t1'],
    });
    writeFileSync(join(shim, 'projects'), 'img-loja-t1\n');
    expect(await adapter.down(shim, join(base, 'sumiu'))).toStrictEqual({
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

  test('[CLI-BUS-U16] a project that does not go down passes the error on, and nothing is given back', async () => {
    const { repo, shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'img-broken-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().down(shim, repo)).toStrictEqual({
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

  test('[CLI-BUS-U17] a copy that cannot be given back passes the error on', async () => {
    const { base, shim, fake } = world();
    const copy = join(base, 'broken-copy');
    mkdirSync(copy);
    writeFileSync(join(shim, 'projects'), 'img-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().down(shim, copy)).toStrictEqual({
      ok: false,
      error: {
        code: 'docker-failed',
        message: `docker run --rm --user 0 --entrypoint chown -v ${copy}:/sandbox sha256:abc -R ${OWNER} /sandbox: boom`,
      },
    });
  });

  test('[CLI-BUS-U18] a folder that cannot be made is told', () => {
    const { base } = world();
    writeFileSync(join(base, 'arquivo'), '');
    expect(new DockerCliAdapter().shim(join(base, 'arquivo/docker'), 'loja-t1', [])).toStrictEqual({
      ok: false,
      error: {
        code: 'shim-failed',
        message: `O docker do sandbox não foi gravado: ENOTDIR: not a directory, mkdir '${base}/arquivo/docker'`,
      },
    });
  });

  test('[CLI-BUS-U19] published lists the host ports the containers of each project publish, once and in order', async () => {
    const { shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'ps-loja-t1\narr-loja-t1\nps-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().published(shim)).toStrictEqual({
      ok: true,
      value: [20003, 20005],
    });
    expect(callsOf(fake)).toStrictEqual([
      'compose -p arr-loja-t1 ps --all --format json',
      'compose -p ps-loja-t1 ps --all --format json',
    ]);
  });

  test('[CLI-BUS-U20] published without projects is empty, and a project that fails passes the error on', async () => {
    const { shim, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const adapter = new DockerCliAdapter();
    expect(await adapter.published(shim)).toStrictEqual({ ok: true, value: [] });
    writeFileSync(join(shim, 'projects'), 'broken-loja-t1\n');
    expect(await adapter.published(shim)).toStrictEqual({
      ok: false,
      error: {
        code: 'docker-failed',
        message: 'docker compose -p broken-loja-t1 ps --all --format json: boom',
      },
    });
  });

  test('[CLI-BUS-U21] usage adds up what the running containers of each folder spend, and zero for a folder without any', async () => {
    const { base, shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'loja-loja-t1\ninfra-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const empty = join(base, 'vazio.docker');
    expect(await new DockerCliAdapter().usage([shim, empty])).toStrictEqual({
      ok: true,
      value: {
        [shim]: { cpu: 14, memory: 512 * 1024 ** 2 + 1.5 * 1024 ** 3 },
        [empty]: { cpu: 0, memory: 0 },
      },
    });
    expect(callsOf(fake)).toStrictEqual([
      'ps --format {{.ID}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}',
      'stats --no-stream --format {{.ID}}|{{.CPUPerc}}|{{.MemUsage}} c1 c2 c4',
    ]);
  });

  test('[CLI-BUS-U23] running lists the services of the sandbox with a container up, once each and in order', async () => {
    const { shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'loja-loja-t1\ninfra-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().running(shim)).toStrictEqual({
      ok: true,
      value: ['api', 'postgres', 'redis'],
    });
  });

  test('[CLI-BUS-U24] halt stops only the services given, each in its own compose project', async () => {
    const { shim, fake } = world();
    writeFileSync(join(shim, 'projects'), 'loja-loja-t1\ninfra-loja-t1\n');
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().halt(shim, ['redis', 'api', 'kafka'])).toStrictEqual({
      ok: true,
      value: ['api', 'redis'],
    });
    expect(callsOf(fake)).toStrictEqual([
      'compose -p infra-loja-t1 stop redis',
      'compose -p loja-loja-t1 stop api',
      'ps --format {{.ID}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}',
    ]);
  });

  test('[CLI-BUS-U25] without projects, nothing runs and nothing is stopped, and docker is not asked', async () => {
    const { shim, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().running(shim)).toStrictEqual({ ok: true, value: [] });
    expect(await new DockerCliAdapter().halt(shim, ['api'])).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(fake, 'calls'))).toBe(false);
  });

  test('[CLI-BUS-U22] usage without projects asks docker nothing', async () => {
    const { shim, fake } = world();
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    expect(await new DockerCliAdapter().usage([shim])).toStrictEqual({
      ok: true,
      value: { [shim]: { cpu: 0, memory: 0 } },
    });
  });
  test('[CLI-BUS-U26] up leaves out the services the sandbox turned off, even named, and keeps the values of its options', () => {
    const { repo, shim, run } = world(['email', 'grafana']);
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
      join(shim, '1-compose.yaml'),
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
    '[CLI-BUS-U27] %s naming only services turned off starts nothing',
    (command) => {
      const { repo, shim, fake } = world(['email']);
      const said = spawnSync(join(shim, 'docker'), ['compose', command, '-d', 'email'], {
        cwd: repo,
        env: { PATH: `${shim}:${fake}:/usr/bin:/bin` },
        encoding: 'utf8',
      });
      expect([said.status, said.stderr]).toStrictEqual([
        0,
        'docker do sandbox loja-t1: desligado neste sandbox, não sobe: email\n',
      ]);
      expect(existsSync(join(fake, 'calls'))).toBe(false);
    },
  );

  test('[CLI-BUS-U28] other commands, files without route and sandboxes without services turned off keep the names', () => {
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
});
