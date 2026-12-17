import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { z } from 'zod';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ContainersProvider, type Relayed, type Route, type Spent } from '../containers.provider';

/** Onde o adapter anota cada projeto do compose que um comando do sandbox usou. */
const PROJECTS = 'projects';

/** Onde ficam as rotas do sandbox: os composes dele, as cópias e os serviços desligados. */
const ROUTES = 'routes.json';

/** Quanto o `docker info` tem para dizer a raiz dos dados: um daemon travado não segura a leitura. */
const ROOT_MS = 10_000;

/** Onde o arquivo é gravado: o caminho (relativo à pasta deles) e o texto, trocado inteiro de uma vez. */
interface TextFiles {
  writeText(path: string, text: string): Result<string, AppError>;
}

/** O que o adapter precisa da montagem para os comandos do sandbox chegarem ao servidor. */
export interface DockerCliConfig {
  /** A pasta do launcher `docker` deste sistema, que vai à frente no PATH do sandbox. */
  readonly launchers: string;
  /** O programa que roda o servidor (o binário do app em modo Node, ou o Node). */
  readonly runtime: string;
  /** O script do servidor, que atende o `relay` do launcher. */
  readonly entry: string;
  /** Os arquivos de uma pasta (a do sandbox): as rotas são gravadas por eles, trocadas inteiras de uma vez. */
  readonly files: (folder: string) => TextFiles;
}

/** As rotas gravadas na pasta do sandbox (o arquivo do projeto já sem links). */
const routesSchema = z.object({
  sandbox: z.string(),
  routes: z.array(z.object({ file: z.string(), rewritten: z.string(), project: z.string() })),
  off: z.array(z.string()),
});

type Routes = z.infer<typeof routesSchema>;

/** O caminho real (sem links), para bater com o que o comando do sandbox nomeia. */
function real(path: string): string {
  return existsSync(path) ? realpathSync(path) : path;
}

/** O arquivo nomeado por quem chamou, absoluto e com a pasta sem links. */
function absolute(file: string, cwd: string): string {
  const full = resolve(cwd, file);
  return join(real(dirname(full)), basename(full));
}

/** Os arquivos que o compose acha sozinho numa pasta, na ordem dele. */
const DEFAULT_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

/** As opções do compose (antes do comando) que levam um valor e ficam com ele. */
const GLOBAL_VALUED = new Set(['--env-file', '--profile', '--ansi', '--progress', '--parallel']);

/** As opções do `up` (e afins) que levam um valor: o valor não é o nome de um serviço. */
const VALUED = new Set([
  '-t',
  '--timeout',
  '--wait-timeout',
  '--scale',
  '--exit-code-from',
  '--attach',
  '--no-attach',
  '--pull',
]);

/** Os comandos que sobem serviços: neles, os desligados nomeados ficam de fora. */
const STARTING = new Set(['up', 'start', 'create', 'restart']);

/** O texto dado, ou nada quando vazio (como o sh, que trata o vazio como ausente). */
function given(text: string | undefined): string | undefined {
  return text === '' ? undefined : text;
}

/** O `docker compose` de quem chamou, separado: o que o adapter troca e o que passa adiante. */
interface Parsed {
  project: string | undefined;
  directory: string | undefined;
  readonly files: string[];
  /** As opções do compose antes do comando (com os valores), sem -p, -f e --project-directory. */
  readonly options: string[];
  command: string | undefined;
  rest: readonly string[];
}

/** As opções que o adapter troca (com o valor no seguinte, ou depois de `=`), pelo campo. */
const TAKEN: Readonly<Record<string, 'project' | 'directory' | 'file'>> = {
  '-p': 'project',
  '--project-name': 'project',
  '-f': 'file',
  '--file': 'file',
  '--project-directory': 'directory',
};

/** Uma opção longa com o valor junto (`--file=x`) separada; as outras, como vieram. */
function split(arg: string): [string, string | undefined] {
  const at = arg.indexOf('=');
  return arg.startsWith('--') && at > 0 ? [arg.slice(0, at), arg.slice(at + 1)] : [arg, undefined];
}

/** Lê a opção em `at` (antes do comando); devolve onde começa o argumento seguinte. */
function option(parsed: Parsed, args: readonly string[], at: number): number {
  const arg = args[at] ?? '';
  const [flag, inline] = split(arg);
  const field = TAKEN[flag];
  if (field === undefined) {
    parsed.options.push(arg);
    // A opção que leva valor fica com ele: o valor não é o comando.
    if (!GLOBAL_VALUED.has(arg)) return at + 1;
    parsed.options.push(args[at + 1] ?? '');
    return at + 2;
  }
  const value = inline ?? args[at + 1] ?? '';
  if (field === 'file') parsed.files.push(value);
  else parsed[field] = given(value);
  return inline === undefined ? at + 2 : at + 1;
}

/** Lê os argumentos depois de `compose`, como o compose os lê. */
function parse(args: readonly string[]): Parsed {
  const parsed: Parsed = {
    project: undefined,
    directory: undefined,
    files: [],
    options: [],
    command: undefined,
    rest: [],
  };
  let at = 0;
  while (at < args.length) {
    const arg = args[at] ?? '';
    if (!arg.startsWith('-')) {
      parsed.command = arg;
      parsed.rest = args.slice(at + 1);
      break;
    }
    at = option(parsed, args, at);
  }
  return parsed;
}

/**
 * Sem -f, os arquivos do compose: os do COMPOSE_FILE, senão o de sempre da pasta do projeto (ou da
 * de quem chamou).
 */
function defaultFiles(
  parsed: Parsed,
  cwd: string,
  env: Readonly<Record<string, string>>,
): string[] {
  const listed = env.COMPOSE_FILE ?? '';
  if (listed !== '')
    return listed.split(env.COMPOSE_PATH_SEPARATOR ?? delimiter).filter((file) => file !== '');
  const folder = parsed.directory ?? '.';
  const found = DEFAULT_FILES.map((name) => join(folder, name)).find((file) =>
    existsSync(resolve(cwd, file)),
  );
  return found === undefined ? [] : [found];
}

/**
 * Os serviços desligados que o comando nomeia, e se ele nomeia algum ligado: só nos comandos que
 * sobem serviços (os valores das opções não são nomes).
 */
function filtered(
  rest: readonly string[],
  off: ReadonlySet<string>,
): { kept: string[]; dropped: string[]; asked: boolean } {
  const kept: string[] = [];
  const dropped: string[] = [];
  let asked = false;
  let value = false;
  for (const arg of rest) {
    const named = !value && !VALUED.has(arg) && !arg.startsWith('-');
    value = !value && VALUED.has(arg);
    if (named && off.has(arg)) {
      dropped.push(arg);
      continue;
    }
    asked ||= named;
    kept.push(arg);
  }
  return { kept, dropped, asked };
}

/** O PATH sem a pasta do launcher: o `docker` que o adapter roda é o de verdade. */
function withoutLaunchers(
  env: Readonly<Record<string, string>>,
  launchers: string,
): Record<string, string> {
  const own = resolve(launchers);
  const path = (env.PATH ?? '')
    .split(delimiter)
    .filter((entry) => entry !== '' && resolve(entry) !== own)
    .join(delimiter);
  return { ...env, PATH: path };
}

/** Os -f do comando levados às cópias, e o que as rotas dizem: a pasta e o projeto de sempre. */
interface Files {
  readonly args: string[];
  readonly routed: boolean;
  readonly directory: string | undefined;
  readonly named: string | undefined;
}

/** Cada arquivo do comando com rota vira a cópia do sandbox; os outros ficam como vieram. */
function routedFiles(stored: Routes, files: readonly string[], cwd: string): Files {
  const table = new Map(stored.routes.map((route) => [route.file, route]));
  const found = files.map((file) => ({ file, route: table.get(absolute(file, cwd)) }));
  const first = found.find(({ route }) => route !== undefined)?.route;
  return {
    args: found.flatMap(({ file, route }) => ['-f', route?.rewritten ?? file]),
    routed: first !== undefined,
    directory: first === undefined ? undefined : dirname(first.file),
    named: first?.project,
  };
}

/** O que o comando faz com os serviços desligados que nomeia: roda sem eles, ou não roda. */
function withoutOff(
  stored: Routes,
  head: readonly string[],
  rest: readonly string[],
): { args: string[] | null; notice: string | null } {
  const { kept, dropped, asked } = filtered(rest, new Set(stored.off));
  const names = dropped.map((name) => ` ${name}`).join('');
  const said = `docker do sandbox ${stored.sandbox}: desligado neste sandbox`;
  if (dropped.length === 0) return { args: [...head, ...kept], notice: null };
  if (!asked) return { args: null, notice: `${said}, não sobe:${names}` };
  return { args: [...head, ...kept], notice: `${said}, fica de fora:${names}` };
}

/**
 * O projeto do compose no sandbox: o dado (pelo comando ou pela rota), senão o do ambiente, senão a
 * pasta de quem chamou; com o sandbox no fim, uma vez só.
 */
function projectOf(
  named: string | undefined,
  sandbox: string,
  cwd: string,
  env: Readonly<Record<string, string>>,
): string {
  const base = named ?? given(env.COMPOSE_PROJECT_NAME) ?? basename(real(cwd));
  return base.endsWith(sandbox) ? base : `${base}-${sandbox}`;
}

/**
 * Leva um `docker compose` do sandbox às rotas: cada arquivo do projeto vira a cópia do sandbox (com
 * a pasta do projeto de sempre, para os caminhos relativos e o `.env` valerem), e o projeto, um só
 * do sandbox. Num compose do sandbox, o `up`, `start`, `create` e `restart` deixam de fora os
 * serviços desligados que vierem nomeados (nomeado, o compose ligaria o profile desligado); se só
 * desligados foram nomeados, nada roda (sem nomes, o compose subiria todos os outros).
 */
function composed(
  stored: Routes,
  args: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>>,
): { args: string[] | null; project: string; notice: string | null } {
  const parsed = parse(args);
  const files = routedFiles(
    stored,
    parsed.files.length > 0 ? parsed.files : defaultFiles(parsed, cwd, env),
    cwd,
  );
  const directory = parsed.directory ?? files.directory;
  const project = projectOf(parsed.project ?? files.named, stored.sandbox, cwd, env);
  const head = [
    'compose',
    ...files.args,
    '-p',
    project,
    ...(directory === undefined ? [] : ['--project-directory', directory]),
    ...parsed.options,
    ...(parsed.command === undefined ? [] : [parsed.command]),
  ];
  if (!files.routed || !STARTING.has(parsed.command ?? ''))
    return { args: [...head, ...parsed.rest], project, notice: null };
  return { ...withoutOff(stored, head, parsed.rest), project };
}

/** Um container como o `docker compose ps --format json` o lista: só as portas publicadas. */
const containerSchema = z.object({
  Publishers: z
    .array(z.object({ PublishedPort: z.number().int().nonnegative() }))
    .nullable()
    .optional(),
});

/**
 * As portas do host publicadas pelos containers da saída do `docker compose ps --format json` (um
 * objeto por linha, ou um vetor, conforme a versão do compose); o que não se lê fica de fora.
 */
function publishedOf(output: string): number[] {
  const text = output.trim();
  if (text === '') return [];
  const lines = text.startsWith('[') ? [text] : text.split('\n');
  return lines
    .flatMap((line) => {
      try {
        const data: unknown = JSON.parse(line);
        const containers = z.array(containerSchema).safeParse(Array.isArray(data) ? data : [data]);
        if (!containers.success) return [];
        return containers.data.flatMap((container) =>
          (container.Publishers ?? []).map((publisher) => publisher.PublishedPort),
        );
      } catch {
        return [];
      }
    })
    .filter((port) => port > 0);
}

/** Os bytes de um tamanho como o `docker stats` escreve (`512KiB`, `1.5GiB`, `20MB`); sem número, 0. */
function bytesOf(text: string): number {
  const found = /^([\d.]+)\s*([KMGT]?i?B)$/i.exec(text.trim());
  if (found?.[1] === undefined || found[2] === undefined) return 0;
  const unit = found[2].toUpperCase();
  const base = unit.includes('I') ? 1024 : 1000;
  const power = ['B', 'K', 'M', 'G', 'T'].indexOf(unit.charAt(0));
  return Math.round(Number(found[1]) * base ** Math.max(0, power));
}

/**
 * O gasto de cada container na saída do `docker stats --format '{{.ID}}|{{.CPUPerc}}|{{.MemUsage}}'`
 * (`ab12|3.50%|120MiB / 31GiB`), pelo id.
 */
function statsOf(output: string): Map<string, Spent> {
  const readings = new Map<string, Spent>();
  for (const line of output.split('\n')) {
    const [id = '', cpu = '', memory = ''] = line.split('|');
    if (id === '') continue;
    readings.set(id, {
      cpu: Number.parseFloat(cpu) || 0,
      memory: bytesOf(memory.split('/')[0] ?? ''),
    });
  }
  return readings;
}

/**
 * Roda o docker e espera: o que ele escreveu, ou o erro com o que ele disse. Roda na pasta do usuário,
 * não na do servidor: os comandos só usam o nome do projeto, e a pasta de onde o servidor subiu pode
 * ter sido apagada depois (o compose aborta com `getwd`, e o sandbox fica de pé).
 */
function docker(args: readonly string[]): Promise<Result<string, AppError>> {
  return new Promise((done) => {
    execFile('docker', [...args], { cwd: homedir() }, (error, stdout, stderr) => {
      done(
        error
          ? fail({
              code: 'docker-failed',
              message: `docker ${args.join(' ')}: ${stderr.trim() || error.message}`,
            })
          : ok(stdout.trim()),
      );
    });
  });
}

/** Um container no ar de um projeto do sandbox: o id, o projeto do compose e o serviço. */
interface Alive {
  readonly id: string;
  readonly project: string;
  readonly service: string;
}

/**
 * O docker da máquina, pelo CLI. Os comandos de docker do sandbox chegam pelo launcher da montagem,
 * que os repassa ao servidor (`relay`): nada é gerado além das rotas, em JSON.
 */
export class DockerCliAdapter extends ContainersProvider {
  constructor(private readonly config: DockerCliConfig) {
    super();
  }

  override isolate(
    folder: string,
    sandbox: string,
    routes: readonly Route[],
    off: readonly string[] = [],
  ): Result<Record<string, string>, AppError> {
    const stored: Routes = {
      sandbox,
      routes: routes.map((route) => ({ ...route, file: real(route.file) })),
      off: [...off],
    };
    const written = this.config
      .files(folder)
      .writeText(ROUTES, `${JSON.stringify(stored, null, 2)}\n`);
    if (!written.ok)
      return fail({
        code: 'isolate-failed',
        message: `As rotas do docker do sandbox não foram gravadas: ${written.error.message}`,
      });
    return ok({
      PATH: `${this.config.launchers}${delimiter}\${PATH}`,
      VERBO_CONTAINERS: folder,
      VERBO_RUNTIME: this.config.runtime,
      VERBO_ENTRY: this.config.entry,
    });
  }

  override relay(
    folder: string,
    args: readonly string[],
    cwd: string,
    env: Readonly<Record<string, string>>,
  ): Result<Relayed, AppError> {
    const own = withoutLaunchers(env, this.config.launchers);
    if (args[0] !== 'compose')
      return ok({ run: { command: 'docker', args: [...args] }, env: own, notice: null });
    const stored = this.routesOf(folder);
    if (!stored.ok) return stored;
    const relayed = composed(
      stored.value,
      args.slice(1),
      isAbsolute(cwd) ? cwd : resolve(cwd),
      env,
    );
    try {
      appendFileSync(join(folder, PROJECTS), `${relayed.project}\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({
        code: 'relay-failed',
        message: `O projeto do sandbox não foi anotado: ${message}`,
      });
    }
    return ok({
      run: relayed.args === null ? null : { command: 'docker', args: relayed.args },
      env: own,
      notice: relayed.notice,
    });
  }

  /** As rotas gravadas na pasta do sandbox. */
  private routesOf(folder: string): Result<Routes, AppError> {
    const file = join(folder, ROUTES);
    try {
      const stored = routesSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (stored.success) return ok(stored.data);
    } catch {
      // Sem o arquivo (ou ilegível), o sandbox não tem rotas: cai no erro abaixo.
    }
    return fail({
      code: 'relay-failed',
      message: `O sandbox não tem as rotas do docker (${file}): suba-o de novo.`,
    });
  }

  override stop(folder: string): Promise<Result<readonly string[], AppError>> {
    return this.each(folder, (project) => ['compose', '-p', project, 'stop']);
  }

  override async down(
    folder: string,
    worktree: string,
  ): Promise<Result<readonly string[], AppError>> {
    // Uma imagem que o próprio sandbox usou serve para devolver a posse depois (nada é baixado).
    const images = await Promise.all(
      this.projectsOf(folder).map((project) => docker(['compose', '-p', project, 'images', '-q'])),
    );
    const image = images
      .flatMap((found) => (found.ok ? found.value.split('\n') : []))
      .find(Boolean);
    const downed = await this.each(folder, (project) => [
      'compose',
      '-p',
      project,
      'down',
      '--volumes',
      '--remove-orphans',
    ]);
    if (!downed.ok || image === undefined || !existsSync(worktree)) return downed;
    const owner = `${String(process.getuid?.() ?? 0)}:${String(process.getgid?.() ?? 0)}`;
    const reclaimed = await docker([
      'run',
      '--rm',
      '--user',
      '0',
      '--entrypoint',
      'chown',
      '-v',
      `${worktree}:/sandbox`,
      image,
      '-R',
      owner,
      '/sandbox',
    ]);
    return reclaimed.ok ? downed : reclaimed;
  }

  override async published(folder: string): Promise<Result<readonly number[], AppError>> {
    const ports: number[] = [];
    for (const project of this.projectsOf(folder)) {
      const listed = await docker(['compose', '-p', project, 'ps', '--all', '--format', 'json']);
      if (!listed.ok) return listed;
      ports.push(...publishedOf(listed.value));
    }
    return ok([...new Set(ports)].toSorted((a, b) => a - b));
  }

  override async usage(
    folders: readonly string[],
  ): Promise<Result<Readonly<Record<string, Spent>>, AppError>> {
    const zero: Spent = { cpu: 0, memory: 0 };
    const totals = new Map<string, Spent>(folders.map((folder) => [folder, zero]));
    // O projeto do compose de cada container no ar → a pasta do sandbox que o subiu.
    const owners = new Map<string, string>();
    for (const folder of folders)
      for (const project of this.projectsOf(folder)) owners.set(project, folder);
    if (owners.size === 0) return ok(Object.fromEntries(totals));
    const listed = await this.alive([...owners.keys()]);
    if (!listed.ok) return listed;
    const containers = listed.value.map(({ id, project }) => ({
      id,
      folder: owners.get(project) ?? '',
    }));
    if (containers.length === 0) return ok(Object.fromEntries(totals));
    const stats = await docker([
      'stats',
      '--no-stream',
      '--format',
      '{{.ID}}|{{.CPUPerc}}|{{.MemUsage}}',
      ...containers.map((container) => container.id),
    ]);
    if (!stats.ok) return stats;
    const readings = statsOf(stats.value);
    for (const { id, folder } of containers) {
      const reading = readings.get(id) ?? zero;
      const total = totals.get(folder) ?? zero;
      totals.set(folder, { cpu: total.cpu + reading.cpu, memory: total.memory + reading.memory });
    }
    return ok(Object.fromEntries(totals));
  }

  override async running(folder: string): Promise<Result<readonly string[], AppError>> {
    const projects = this.projectsOf(folder);
    if (projects.length === 0) return ok([]);
    const listed = await this.alive(projects);
    if (!listed.ok) return listed;
    return ok([...new Set(listed.value.map(({ service }) => service))].toSorted());
  }

  override async halt(
    folder: string,
    services: readonly string[],
  ): Promise<Result<readonly string[], AppError>> {
    const projects = this.projectsOf(folder);
    if (projects.length === 0 || services.length === 0) return ok([]);
    const listed = await this.alive(projects);
    if (!listed.ok) return listed;
    const wanted = listed.value.filter(({ service }) => services.includes(service));
    const byProject = Map.groupBy(wanted, ({ project }) => project);
    const done = await Promise.all(
      [...byProject].map(([project, found]) =>
        docker(['compose', '-p', project, 'stop', ...new Set(found.map(({ service }) => service))]),
      ),
    );
    const failed = done.find((result) => !result.ok);
    if (failed && !failed.ok) return failed;
    return ok([...new Set(wanted.map(({ service }) => service))].toSorted());
  }

  override root(): Promise<Result<string | null, AppError>> {
    return new Promise((done) => {
      execFile(
        'docker',
        ['info', '--format', '{{.DockerRootDir}}'],
        { cwd: homedir(), timeout: ROOT_MS },
        (error, stdout, stderr) => {
          if (error !== null && 'code' in error && error.code === 'ENOENT') return done(ok(null));
          const root = stdout.trim();
          if (error !== null)
            return done(
              fail({
                code: 'docker-failed',
                message: `docker info: ${stderr.trim() || error.message}`,
              }),
            );
          if (!isAbsolute(root) || root.includes('\n'))
            return done(
              fail({
                code: 'docker-failed',
                message: `docker info: raiz inválida (${root || 'vazia'})`,
              }),
            );
          done(ok(root));
        },
      );
    });
  }

  /** Os containers no ar dos projetos dados: o id, o projeto do compose e o serviço. */
  private async alive(projects: readonly string[]): Promise<Result<Alive[], AppError>> {
    const listed = await docker([
      'ps',
      '--format',
      '{{.ID}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}',
    ]);
    if (!listed.ok) return listed;
    return ok(
      listed.value
        .split('\n')
        .map((line) => line.split('|'))
        .flatMap(([id = '', project = '', service = '']) =>
          id === '' || !projects.includes(project) ? [] : [{ id, project, service }],
        ),
    );
  }

  /** Os projetos anotados pelo `docker` do sandbox, sem repetir. */
  private projectsOf(folder: string): string[] {
    const file = join(folder, PROJECTS);
    return existsSync(file)
      ? [
          ...new Set(
            readFileSync(file, 'utf8')
              .split('\n')
              .filter((line) => line !== ''),
          ),
        ]
      : [];
  }

  /** O comando dado em cada projeto anotado (sem repetir), em paralelo. */
  private async each(
    folder: string,
    args: (project: string) => readonly string[],
  ): Promise<Result<readonly string[], AppError>> {
    const projects = this.projectsOf(folder);
    const done = await Promise.all(projects.map((project) => docker(args(project))));
    const failed = done.find((result) => !result.ok);
    return failed && !failed.ok ? failed : ok(projects);
  }
}
