import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { at, problem, type Problem } from '../shared/problem.js';
import { runTool } from '../shared/tools.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** O Knip resolve os padrões a partir da pasta do config: ele é escrito na raiz só durante a execução. */
const CONFIG_FILE = '.imago-knip.json';

const SPECS = ['src/**/*.spec.{ts,tsx}', 'src/**/*.mock.ts'];

/**
 * O config do app e das ferramentas: as entradas são as do Electron, das configs e dos binários.
 * Sem as specs, o plugin do Vitest fica desligado: ligado, ele faz de cada spec uma entrada, e o
 * `ignore` só esconde os achados delas (o que só uma spec usa continuaria contando como usado).
 */
function knipConfig(withSpecs: boolean): Record<string, unknown> {
  const plugins = withSpecs ? {} : { vitest: false };
  return {
    workspaces: {
      '.': {
        entry: [
          'src/main/index.ts',
          'src/preload/index.ts',
          'src/renderer/src/main.tsx',
          'src/renderer/src/env.d.ts',
          'electron.vite.config.mts',
          'vitest.config.mts',
        ],
        project: ['src/**/*.{ts,tsx}', '*.config.mts'],
        ignore: withSpecs ? [] : SPECS,
        // Par do @testing-library/react: instalado para ele, nunca importado.
        ignoreDependencies: ['@testing-library/dom'],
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

function runKnip(root: string, withSpecs: boolean): KnipIssue[] {
  const config = join(root, CONFIG_FILE);
  writeFileSync(config, JSON.stringify(knipConfig(withSpecs)));
  try {
    const result = runTool(root, 'knip', [
      '--config',
      CONFIG_FILE,
      '--reporter',
      'json',
      '--no-exit-code',
      '--no-progress',
    ]);
    if (result.status !== 0)
      throw new Error(`O Knip falhou:\n${`${result.stdout}${result.stderr}`.trim()}`);
    return (JSON.parse(result.stdout) as { issues?: KnipIssue[] }).issues ?? [];
  } finally {
    rmSync(config, { force: true });
  }
}

/** `dead-code`: arquivos, exports e dependências sem uso, em duas passadas (sem e com as specs). */
export function checkDeadCode(root: string): Outcome {
  const problems = [false, true].flatMap((withSpecs) =>
    runKnip(root, withSpecs).flatMap((issue) => issueProblems(issue, withSpecs)),
  );
  const unique = [...new Map(problems.map((item) => [JSON.stringify(item), item])).values()];
  return outcomeOf('dead-code', unique, 'nenhum arquivo, export ou dependência sem uso');
}
