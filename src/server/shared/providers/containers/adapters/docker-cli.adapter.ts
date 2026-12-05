import { execFile } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ContainersProvider, type Route, type Spent } from '../containers.provider';

/** Onde o `docker` do sandbox anota cada projeto do compose que usou. */
const PROJECTS = 'projects';

/** Um texto entre aspas simples do shell. */
function quoted(text: string): string {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

/** O caminho real (sem links), para bater com o que o `docker` do sandbox calcula. */
function real(path: string): string {
  return existsSync(path) ? realpathSync(path) : path;
}

/** A tabela das rotas, em `case`: o arquivo do projeto → a cópia, a pasta e o nome do projeto. */
function table(routes: readonly Route[]): string {
  return routes
    .map(
      (route) =>
        `    ${quoted(real(route.file))}) printf '%s\\n' ${quoted(`${route.rewritten}|${dirname(real(route.file))}|${route.project}`)} ;;`,
    )
    .join('\n');
}

/** A função `off` do sh, que diz se o serviço está desligado: sem nenhum, nenhum nome bate. */
function offOf(off: readonly string[]): string {
  const names = off.length === 0 ? '' : `\n    ${off.map(quoted).join('|')}) return 0 ;;`;
  return `off() {\n  case "$1" in${names}\n    *) return 1 ;;\n  esac\n}`;
}

/** Sem `-f`, os arquivos do compose: os do COMPOSE_FILE, senão o de sempre da pasta do projeto. */
const FILES = `if [ -z "$files" ] && [ -n "\${COMPOSE_FILE:-}" ]; then
  files=$(printf '%s' "$COMPOSE_FILE" | tr "\${COMPOSE_PATH_SEPARATOR:-:}" '\\n')
fi
if [ -z "$files" ]; then
  for name in compose.yaml compose.yml docker-compose.yaml docker-compose.yml; do
    if [ -f "\${directory:-.}/$name" ]; then files="\${directory:-.}/$name"; break; fi
  done
fi`;

/**
 * O fim do `docker` do sandbox: com os argumentos do comando por último, deixa de fora do `up`,
 * `start`, `create` e `restart` de um compose do sandbox os serviços desligados nomeados (não os
 * valores das opções) e roda o compose; se só desligados foram nomeados, nada roda.
 */
const LAUNCH = `case "$command" in up|start|create|restart) filter=$routed ;; *) filter='' ;; esac
i=0; value=''; asked=''; dropped=''
while [ "$i" -lt "$kept" ]; do
  arg=$1; shift; i=$((i + 1))
  if [ -n "$filter" ] && [ "$i" -gt $((before + 1)) ]; then
    if [ -n "$value" ]; then
      value=''
    else
      case "$arg" in
        -t|--timeout|--wait-timeout|--scale|--exit-code-from|--attach|--no-attach|--pull) value=1 ;;
        -*) ;;
        *)
          if off "$arg"; then dropped="$dropped $arg"; continue; fi
          asked=1 ;;
      esac
    fi
  fi
  set -- "$@" "$arg"
done
if [ -n "$dropped" ] && [ -z "$asked" ]; then
  printf 'docker do sandbox %s: desligado neste sandbox, não sobe:%s\\n' "$sandbox" "$dropped" >&2
  exit 0
fi
[ -z "$dropped" ] || printf 'docker do sandbox %s: desligado neste sandbox, fica de fora:%s\\n' "$sandbox" "$dropped" >&2
exec docker compose "$@"
`;

/**
 * O `docker` do sandbox, em sh: tira a si mesmo do PATH, deixa passar o que não é `docker compose`
 * e, no compose, troca cada arquivo do projeto pela cópia do sandbox (com a pasta do projeto de
 * sempre, para os caminhos relativos e o `.env` valerem), e o projeto por um só do sandbox. Num
 * compose do sandbox, o `up`, `start`, `create` e `restart` deixam de fora os serviços desligados
 * (`off`) que vierem nomeados, porque nomeado o compose liga o profile desligado; se só desligados
 * foram nomeados, nada sobe (sem nomes, o compose subiria todos os outros).
 */
function script(
  folder: string,
  sandbox: string,
  routes: readonly Route[],
  off: readonly string[],
): string {
  return `#!/bin/sh
# O docker do sandbox ${sandbox} do Verbo ADE (gerado a cada subida: não edite).
# Todo \`docker compose\` daqui usa a cópia do compose do sandbox e um projeto só dele.
here=${quoted(folder)}
sandbox=${quoted(sandbox)}
PATH=$(printf '%s' "$PATH" | tr ':' '\\n' | grep -vxF "$here" | paste -sd: -)
export PATH
if [ "$1" != compose ]; then exec docker "$@"; fi
shift
route() {
  case "$1" in
${table(routes)}
    *) return 1 ;;
  esac
}
${offOf(off)}
absolute() {
  ( cd "$(dirname -- "$1")" 2>/dev/null && printf '%s/%s\\n' "$(pwd -P)" "$(basename -- "$1")" ) || printf '%s\\n' "$1"
}
project=''; directory=''; files=''; command=''; before=0
count=$#; seen=0
while [ "$seen" -lt "$count" ]; do
  arg=$1; shift; seen=$((seen + 1))
  case "$arg" in
    -p|--project-name) project=$1; shift; seen=$((seen + 1)) ;;
    --project-name=*) project=\${arg#*=} ;;
    -f|--file) files="$files$1
"; shift; seen=$((seen + 1)) ;;
    --file=*) files="$files\${arg#*=}
" ;;
    --project-directory) directory=$1; shift; seen=$((seen + 1)) ;;
    --project-directory=*) directory=\${arg#*=} ;;
    --env-file|--profile|--ansi|--progress|--parallel)
      set -- "$@" "$arg" "$1"; shift; seen=$((seen + 1)); before=$((before + 2)) ;;
    -*) set -- "$@" "$arg"; before=$((before + 1)) ;;
    *)
      command=$arg
      set -- "$@" "$arg"
      while [ "$seen" -lt "$count" ]; do set -- "$@" "$1"; shift; seen=$((seen + 1)); done ;;
  esac
done
${FILES}
kept=$#
named=''; routed=''
old_ifs=$IFS
IFS='
'
for file in $files; do
  [ -n "$file" ] || continue
  found=$(route "$(absolute "$file")") || found=''
  if [ -n "$found" ]; then
    routed=1
    copy=\${found%%|*}; rest=\${found#*|}
    [ -n "$directory" ] || directory=\${rest%%|*}
    [ -n "$named" ] || named=\${rest#*|}
    set -- "$@" -f "$copy"
  else
    set -- "$@" -f "$file"
  fi
done
IFS=$old_ifs
base=\${project:-\${named:-\${COMPOSE_PROJECT_NAME:-$(basename -- "$(pwd -P)")}}}
case "$base" in
  *"$sandbox") final=$base ;;
  *) final="$base-$sandbox" ;;
esac
set -- "$@" -p "$final"
[ -z "$directory" ] || set -- "$@" --project-directory "$directory"
printf '%s\\n' "$final" >> "$here/${PROJECTS}"
${LAUNCH}`;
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

/** O docker da máquina, pelo CLI: o `docker` do sandbox é um sh na pasta dele. */
export class DockerCliAdapter extends ContainersProvider {
  override shim(
    folder: string,
    sandbox: string,
    routes: readonly Route[],
    off: readonly string[] = [],
  ): Result<string, AppError> {
    try {
      mkdirSync(folder, { recursive: true });
      const file = join(folder, 'docker');
      writeFileSync(file, script(folder, sandbox, routes, off));
      chmodSync(file, 0o755);
      return ok(folder);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({
        code: 'shim-failed',
        message: `O docker do sandbox não foi gravado: ${message}`,
      });
    }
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
