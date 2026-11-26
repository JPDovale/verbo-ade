import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** As ferramentas que os gates rodam: dependências deste pacote (ou do app, o TypeScript). */
export type ToolName = 'jscpd' | 'knip' | 'oxlint' | 'prettier' | 'typescript';

const BINARIES: Readonly<Record<ToolName, string>> = {
  jscpd: 'jscpd',
  knip: 'knip',
  oxlint: 'oxlint',
  prettier: 'prettier',
  typescript: 'tsc',
};

/**
 * Um arquivo de cada ferramenta, resolvido daqui. Os especificadores estão escritos por extenso (não
 * montados a partir do nome) para o grafo de dependências enxergar cada uma.
 */
const LOCATIONS: Readonly<Record<ToolName, () => string>> = {
  jscpd: () => import.meta.resolve('jscpd/package.json'),
  knip: () => import.meta.resolve('knip'),
  oxlint: () => import.meta.resolve('oxlint/package.json'),
  prettier: () => import.meta.resolve('prettier/package.json'),
  typescript: () => createRequire(import.meta.url).resolve('typescript/package.json'),
};

interface PackageManifest {
  readonly name?: string;
  readonly bin?: string | Readonly<Record<string, string>>;
}

function manifestAt(dir: string): PackageManifest | undefined {
  const file = join(dir, 'package.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PackageManifest) : undefined;
}

/** A pasta instalada da ferramenta: a primeira acima do arquivo resolvido cujo manifesto é o dela. */
function packageRoot(name: ToolName): string {
  const location = LOCATIONS[name]();
  let dir = dirname(location.startsWith('file:') ? fileURLToPath(location) : location);
  while (manifestAt(dir)?.name !== name) {
    if (dir === dirname(dir)) throw new Error(`Não achei o pacote instalado "${name}".`);
    dir = dirname(dir);
  }
  return dir;
}

function binPath(name: ToolName): string {
  const root = packageRoot(name);
  const bin = manifestAt(root)?.bin;
  const relative = typeof bin === 'string' ? bin : bin?.[BINARIES[name]];
  if (!relative) throw new Error(`O pacote "${name}" não declara o binário "${BINARIES[name]}".`);
  return join(root, relative);
}

/** O que uma ferramenta devolveu: o código de saída (nulo quando um sinal a encerrou) e a saída. */
export interface ToolResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Roda o binário de uma ferramenta com este Node, na pasta `cwd`, sem travar os outros gates. */
export function runTool(cwd: string, name: ToolName, args: readonly string[]): Promise<ToolResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [binPath(name), ...args], { cwd });
    const stdout: string[] = [];
    const stderr: string[] = [];
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => stdout.push(chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', (status) =>
      resolve({ status, stdout: stdout.join(''), stderr: stderr.join('') }),
    );
  });
}
