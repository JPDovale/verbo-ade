import { diskPathIn } from '../../../../shared/kernel/place';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Os lockfiles que dizem o gerenciador de pacotes, do mais específico ao `npm`. */
const MANAGERS: readonly (readonly [string, string])[] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
  ['package-lock.json', 'npm'],
];

/** Onde as variáveis de um projeto costumam estar descritas (os exemplos, e o `.env` de verdade). */
const ENV_FILES = ['.env.example', '.env.sample', '.env.template', '.env.dist', '.env'];

/** Os `scripts` do `package.json`, se ele existe e tem. */
function scriptsOf(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || !('scripts' in data)) return {};
  const { scripts } = data;
  return typeof scripts === 'object' && scripts !== null ? { ...scripts } : {};
}

/** Os nomes de arquivo do docker compose. */
const COMPOSES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

/** As pastas de um monorepo onde as aplicações costumam morar. */
const WORKSPACES = ['apps', 'services'];

/** Uma variável de porta de um `.env` e a porta de sempre dela, se o `.env` diz. */
interface Found {
  readonly name: string;
  readonly usual: number | null;
}

/** As variáveis de porta de um `.env` (as que terminam em `PORT`), com o valor de sempre. */
function portsIn(text: string): Found[] {
  return text.split('\n').flatMap((line) => {
    const found = /^\s*(?:export\s+)?((?:[A-Za-z_][A-Za-z0-9_]*)?PORT)\s*=\s*["']?(\d{2,5})?/.exec(
      line,
    );
    return found?.[1] === undefined
      ? []
      : [{ name: found[1], usual: found[2] === undefined ? null : Number(found[2]) }];
  });
}

/** As linhas de `ports` da receita: a primeira é a `open`; a porta de sempre, quando se sabe. */
function portLines(ports: readonly Found[]): string[] {
  const listed = ports.length > 0 ? ports : [{ name: 'PORT', usual: null }];
  return listed.flatMap((port, index) => [
    `  - env: ${port.name}`,
    ...(index === 0 ? ['    open: true'] : []),
    ...(port.usual === null ? [] : [`    default: ${String(port.usual)}`]),
  ]);
}

/** Uma lista da receita (`copy`, `compose`): os itens, ou `[]`. */
function listLines(key: string, items: readonly string[]): string[] {
  return items.length === 0 ? [`${key}: []`] : [`${key}:`, ...items.map((item) => `  - ${item}`)];
}

/**
 * Uma receita sugerida para o projeto, mapeada do que o repositório mostra: o gerenciador de pacotes
 * (pelo lockfile), o comando de subir (o script `dev`, senão o `start`), as variáveis de porta dos
 * `.env` (senão `PORT`, com a porta de sempre), os `.env` de fora do git, para serem copiados (o da
 * raiz e os das aplicações em `apps/` e `services/`), e os composes de nome padrão. É um
 * começo para a pessoa (ou um agente) ajustar.
 */
export class SuggestService {
  constructor(private readonly disk: DocumentsProvider) {}

  execute(project: string): string {
    const has = (file: string): boolean => this.disk.readText(diskPathIn(project, file)).ok;
    const manager = MANAGERS.find(([lock]) => has(lock))?.[1] ?? 'npm';
    const pkg = this.disk.readData(diskPathIn(project, 'package.json'));
    const scripts = pkg.ok ? scriptsOf(pkg.value) : {};
    const run = this.runOf(manager, scripts, pkg.ok);
    const folders = ['', ...this.applications(project)];
    const ports = folders
      .flatMap((folder) =>
        ENV_FILES.flatMap((file) => {
          const text = this.disk.readText(diskPathIn(project, `${folder}${file}`));
          return text.ok ? portsIn(text.value) : [];
        }),
      )
      .filter((port, at, all) => all.findIndex((other) => other.name === port.name) === at);
    const copies = folders.map((folder) => `${folder}.env`).filter(has);
    const composes = folders.flatMap((folder) =>
      COMPOSES.map((file) => `${folder}${file}`).filter(has),
    );
    const lines = [
      '# Como a aplicação sobe num sandbox do Verbo ADE.',
      '# Cada sandbox é uma cópia limpa do repositório, com portas só dele: a aplicação precisa',
      '# ler as portas das variáveis abaixo. Em env e nos arquivos de copy, ${VARIAVEL} vira a',
      '# porta do sandbox, e as portas de sempre (default, as publicadas nos composes) viram as',
      '# dele; ${SANDBOX_ID} e ${SANDBOX_NAME} dizem qual é ele.',
      'version: 1',
      'setup:',
      ...(pkg.ok ? [`  - ${manager} install`] : ['  # - o comando que instala as dependências']),
      `run: ${run}`,
      'ports:',
      ...portLines(ports),
      'env: {}',
      ...listLines('copy', copies),
      ...listLines('compose', composes),
    ];
    return `${lines.join('\n')}\n`;
  }

  /** As pastas das aplicações de um monorepo (`apps/web/`, `services/api/`), com a barra no fim. */
  private applications(project: string): string[] {
    return WORKSPACES.flatMap((workspace) => {
      const entries = this.disk.list(diskPathIn(project, workspace));
      return entries.ok
        ? entries.value
            .filter((entry) => entry.kind === 'folder')
            .map((entry) => `${workspace}/${entry.name}/`)
        : [];
    });
  }

  private runOf(manager: string, scripts: Record<string, unknown>, node: boolean): string {
    if (typeof scripts.dev === 'string') return `${manager} run dev`;
    if (typeof scripts.start === 'string') return `${manager} start`;
    return node ? `${manager} run dev` : '"o comando que sobe a aplicação"';
  }
}
