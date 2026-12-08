import { relative } from 'node:path';
import { at, problem, type Problem } from '../shared/problem.js';
import type { ToolResult } from '../shared/tools.js';
import { outcomeOf, type Outcome } from './outcome.js';

/**
 * O que os gates entendem da saída das ferramentas: cada gate só roda o programa e entrega o que ele
 * devolveu a uma destas funções, que decidem os problemas e o resultado.
 */

/** Toda a saída de uma ferramenta, sem as pontas em branco. */
function outputOf(result: ToolResult): string {
  return `${result.stdout}${result.stderr}`.trim();
}

const DIAGNOSTIC = /^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/;

/** Os erros do `tsc` como problemas (`arquivo(linha,coluna): error TSxxxx: …`). */
function parseDiagnostics(output: string): Problem[] {
  return output.split('\n').flatMap((line) => {
    const match = DIAGNOSTIC.exec(line.trim());
    if (!match) return [];
    const [, file = '', row = '', code = '', message = ''] = match;
    return [problem(code, `${file}:${row}`, message, 'Corrija o tipo (sem cast, sem @ts-…).')];
  });
}

/** Uma execução do `tsc`: os argumentos (o projeto) e o que ele devolveu. */
interface TypeRun {
  readonly args: readonly string[];
  readonly result: ToolResult;
}

/** Os problemas de um projeto: os diagnósticos, ou, numa falha sem nenhum, o comando e a saída. */
function typeProblems({ args, result }: TypeRun): Problem[] {
  if (result.status === 0) return [];
  const found = parseDiagnostics(`${result.stdout}${result.stderr}`);
  return found.length > 0
    ? found
    : [problem('tsc', args.join(' '), outputOf(result), 'Corrija o erro do TypeScript.')];
}

/** `types`: os problemas de todos os projetos, na ordem dos projetos. */
export function typesOutcome(runs: readonly TypeRun[]): Outcome {
  return outcomeOf('types', runs.flatMap(typeProblems), 'sem erros de tipo');
}

const LINT_LINE = /^(.+?):(\d+):\d+: (.*) \[(?:Error|Warning)\/(.+)\]$/;

/** A saída `unix` do oxlint como problemas (`arquivo:linha:coluna: mensagem [Error/regra]`). */
function parseLint(output: string): Problem[] {
  return output.split('\n').flatMap((line) => {
    const match = LINT_LINE.exec(line.trim());
    if (!match) return [];
    const [, file = '', row = '', message = '', rule = ''] = match;
    return [
      problem(
        rule,
        `${file}:${row}`,
        message,
        'Corrija o código; nenhuma regra é desligada por comentário.',
      ),
    ];
  });
}

/** `lint`: cada diagnóstico é um problema; uma falha sem nenhum é um erro do oxlint, com a saída. */
export function lintOutcome(result: ToolResult): Outcome {
  const problems = parseLint(result.stdout);
  const broken = result.status !== 0 && problems.length === 0;
  return outcomeOf(
    'lint',
    broken ? [problem('oxlint', '.', outputOf(result), 'Corrija o erro do oxlint.')] : problems,
    'sem problemas de lint',
  );
}

/** Os arquivos que o `prettier --check` acusa (`[warn] arquivo`), sem a linha de resumo. */
function parseUnformatted(output: string): Problem[] {
  return output
    .split('\n')
    .map((line) => /^\[warn\] (.+)$/.exec(line.trim())?.[1])
    .filter((file): file is string => file !== undefined && !file.startsWith('Code style issues'))
    .map((file) => problem('format', file, 'O arquivo não está formatado.', 'Rode `pnpm format`.'));
}

/** `format`: cada arquivo acusado é um problema; uma falha sem arquivo acusado é um erro do Prettier. */
export function formatOutcome(result: ToolResult): Outcome {
  const problems = result.status === 0 ? [] : parseUnformatted(`${result.stdout}${result.stderr}`);
  const broken = result.status !== 0 && problems.length === 0;
  return outcomeOf(
    'format',
    broken ? [problem('prettier', '.', outputOf(result), 'Corrija o erro do Prettier.')] : problems,
    'tudo formatado',
  );
}

/** Um bloco deste tamanho repetido literalmente em outro lugar é duplicação. */
export const MIN_LINES = 10;
export const MIN_TOKENS = 70;

interface Fragment {
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

interface Clone {
  readonly firstFile: Fragment;
  readonly secondFile: Fragment;
  readonly lines: number;
}

function cloneProblems(root: string, clones: readonly Clone[]): Problem[] {
  return clones.map(({ firstFile: a, secondFile: b, lines }) =>
    problem(
      'duplicate',
      `${relative(root, a.name)}:${a.start}`,
      `As linhas ${a.start}-${a.end} repetem ${relative(root, b.name)}:${b.start}-${b.end} (${lines} linhas).`,
      'Reaproveite o código que já existe (uma função, um tipo) em vez de copiá-lo.',
    ),
  );
}

/**
 * `duplication`: cada bloco repetido do relatório JSON do jscpd (caminhos absolutos) é um problema.
 * Sem relatório, o jscpd falhou: o erro leva a saída dele.
 */
export function duplicationOutcome(
  root: string,
  report: string | undefined,
  result: ToolResult,
): Outcome {
  if (report === undefined) throw new Error(`O jscpd falhou:\n${outputOf(result)}`);
  const clones = (JSON.parse(report) as { duplicates?: readonly Clone[] }).duplicates ?? [];
  return outcomeOf(
    'duplication',
    cloneProblems(root, clones),
    `nenhum bloco de ${MIN_LINES}+ linhas repetido`,
  );
}

const SPECS = ['src/**/*.spec.{ts,tsx}', 'src/**/*.mock.ts'];

/**
 * O config do Knip para o app e as ferramentas: as entradas são as do Electron, das configs e dos
 * binários. Sem as specs, o plugin do Vitest fica desligado: ligado, ele faz de cada spec uma entrada,
 * e o `ignore` só esconde os achados delas (o que só uma spec usa continuaria contando como usado).
 */
export function knipConfig(withSpecs: boolean): Record<string, unknown> {
  const plugins = withSpecs ? {} : { vitest: false };
  return {
    workspaces: {
      '.': {
        entry: [
          'src/main/index.ts',
          'src/server/index.ts',
          'src/preload/index.ts',
          'src/renderer/src/main.tsx',
          'src/renderer/src/env.d.ts',
          'electron.vite.config.mts',
          'vitest.config.mts',
        ],
        project: ['src/**/*.{ts,tsx}', '*.config.mts'],
        ignore: withSpecs ? [] : SPECS,
        // Par do @testing-library/react: instalado para ele, nunca importado. O tailwindcss e as fontes
        // entram pelo CSS (os `@import` do tokens.css), que o Knip não lê. O addon do modelo de fala
        // só é carregado na primeira transcrição (`createRequire`, no adapter), que o Knip não segue.
        ignoreDependencies: [
          '@testing-library/dom',
          'sherpa-onnx-node',
          'tailwindcss',
          '@fontsource-variable/geist',
          '@fontsource-variable/geist-mono',
        ],
        ...plugins,
      },
      'tools/quality': {
        entry: ['src/entries/cli.ts'],
        project: ['src/**/*.ts'],
        ignore: withSpecs ? [] : ['src/**/*.spec.ts'],
        ...plugins,
      },
    },
  };
}

interface IssueKind {
  readonly code: string;
  readonly message: (name: string) => string;
  readonly hint: string;
}

const UNUSED_EXPORT: IssueKind = {
  code: 'unused-export',
  message: (name) => `O export "${name}" não é usado.`,
  hint: 'Tire o export (ou o código).',
};
const UNUSED_TYPE: IssueKind = {
  code: 'unused-type',
  message: (name) => `O tipo exportado "${name}" não é usado.`,
  hint: 'Tire o export (ou o tipo).',
};
const unusedDependency = (label: string): IssueKind => ({
  code: 'unused-dependency',
  message: (name) => `${label} "${name}" não é usada.`,
  hint: 'Remova-a do package.json.',
});

/** Os tipos de achado do Knip que o gate reporta, pela chave no relatório. */
const ISSUES: Readonly<Record<string, IssueKind>> = {
  files: {
    code: 'unused-file',
    message: () => 'Nada importa este arquivo.',
    hint: 'Apague-o, ou use-o.',
  },
  dependencies: unusedDependency('A dependência'),
  devDependencies: unusedDependency('A dependência de desenvolvimento'),
  unlisted: {
    code: 'unlisted-dependency',
    message: (name) => `"${name}" é usado mas não está no package.json.`,
    hint: 'Declare-o no package.json (versão exata).',
  },
  binaries: {
    code: 'unlisted-binary',
    message: (name) => `O binário "${name}" é usado mas nenhuma dependência o fornece.`,
    hint: 'Declare o pacote que o fornece.',
  },
  unresolved: {
    code: 'unresolved-import',
    message: (name) => `O import "${name}" não resolve.`,
    hint: 'Corrija o caminho.',
  },
  exports: UNUSED_EXPORT,
  nsExports: UNUSED_EXPORT,
  types: UNUSED_TYPE,
  nsTypes: UNUSED_TYPE,
  enumMembers: {
    code: 'unused-enum-member',
    message: (name) => `O membro "${name}" não é usado.`,
    hint: 'Remova-o.',
  },
  duplicates: {
    code: 'duplicate-export',
    message: (name) => `"${name}" é exportado mais de uma vez.`,
    hint: 'Exporte uma vez só.',
  },
};

/** Sem as specs, as devDependencies não contam (só as specs as usam); com elas, só o que é de dependência. */
const SPECS_ISSUES = new Set(['devDependencies', 'unlisted', 'binaries', 'unresolved']);

interface KnipItem {
  readonly name?: string;
  readonly line?: number;
}

interface KnipIssue {
  readonly file: string;
  readonly [type: string]: unknown;
}

function itemOf(item: unknown, file: string): { name: string; line: number | undefined } {
  if (Array.isArray(item)) {
    const parts = item as readonly KnipItem[];
    return { name: parts.map((part) => part.name ?? '').join(' = '), line: parts[0]?.line };
  }
  const value = item as KnipItem;
  return { name: value.name ?? file, line: value.line };
}

/** Os problemas de um arquivo do relatório do Knip, só dos tipos que a passada responde. */
function issueProblems(issue: KnipIssue, withSpecs: boolean): Problem[] {
  return Object.entries(issue).flatMap(([type, items]) => {
    const kind = ISSUES[type];
    if (!kind || !Array.isArray(items) || SPECS_ISSUES.has(type) !== withSpecs) return [];
    return items.map((item: unknown) => {
      const { name, line } = itemOf(item, issue.file);
      return problem(kind.code, at(issue.file, line), kind.message(name), kind.hint);
    });
  });
}

/** Os problemas de uma passada do Knip (relatório JSON); uma saída com erro é uma falha dele. */
function passProblems(result: ToolResult, withSpecs: boolean): Problem[] {
  if (result.status !== 0) throw new Error(`O Knip falhou:\n${outputOf(result)}`);
  const issues = (JSON.parse(result.stdout) as { issues?: readonly KnipIssue[] }).issues ?? [];
  return issues.flatMap((issue) => issueProblems(issue, withSpecs));
}

/** `dead-code`: as duas passadas (sem e com as specs), cada achado uma vez só. */
export function deadCodeOutcome(code: ToolResult, specs: ToolResult): Outcome {
  const problems = [...passProblems(code, false), ...passProblems(specs, true)];
  const unique = [...new Map(problems.map((item) => [JSON.stringify(item), item])).values()];
  return outcomeOf('dead-code', unique, 'nenhum arquivo, export ou dependência sem uso');
}
