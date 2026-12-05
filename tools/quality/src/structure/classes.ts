import { posix } from 'node:path';
import { camel, pascal, stemOf } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import type { ExportShape } from '../shared/roles.js';
import { lineOf, nameOf, type AstNode, type SourceFile } from '../shared/source.js';
import { classMembers, valueExports } from './exports.js';
import { roleSources, type AppFile, type AppProject } from './project.js';

/** O nome que o único export do arquivo precisa ter. */
function expectedName(file: AppFile, shape: ExportShape, suffix: string): string {
  if (shape === 'hook') return camel(stemOf(file.path));
  if (shape === 'function' || shape === 'value') return `${camel(stemOf(file.path))}${suffix}`;
  const owner =
    file.folder?.role === 'provider'
      ? posix.basename(posix.dirname(file.inner))
      : stemOf(file.path);
  return `${pascal(owner)}${suffix}`;
}

const KINDS: Readonly<Record<ExportShape, string>> = {
  class: 'class',
  component: 'function',
  hook: 'function',
  function: 'function',
  value: 'value',
};

const ARTICLES: Readonly<Partial<Record<string, string>>> = {
  class: 'a classe',
  value: 'a constante',
};

function exportProblems(
  file: AppFile,
  source: SourceFile,
  shape: ExportShape,
  suffix: string,
): Problem[] {
  const exported = valueExports(source);
  const name = expectedName(file, shape, suffix);
  const only = exported[0];
  if (exported.length === 1 && only?.name === name && only.kind === KINDS[shape]) return [];
  return [
    problem(
      'VERBO-S008',
      file.path,
      `O arquivo exporta ${exported.map((item) => item.name).join(', ') || 'nada'}; deve exportar só ${ARTICLES[KINDS[shape]] ?? 'a função'} ${name}.`,
      'Um arquivo, uma coisa: o export tem o nome do arquivo (tipos podem acompanhar).',
    ),
  ];
}

/** Os métodos públicos de instância de uma classe (fora o construtor). */
function publicMethods(node: AstNode): AstNode[] {
  return classMembers(node).filter(
    (member) =>
      (member.type === 'MethodDefinition' || member.type === 'TSAbstractMethodDefinition') &&
      member['kind'] === 'method' &&
      member['static'] !== true &&
      member['accessibility'] !== 'private' &&
      member['accessibility'] !== 'protected',
  );
}

const SINGLE_METHOD: Readonly<Partial<Record<string, string>>> = {
  service: 'execute',
  handler: 'handle',
};

function methodProblems(file: AppFile, source: SourceFile, method: string): Problem[] {
  const declared = valueExports(source).find((item) => item.kind === 'class');
  if (!declared) return [];
  const methods = publicMethods(declared.node).map((member) => nameOf(member['key']) ?? '?');
  if (methods.length === 1 && methods[0] === method) return [];
  return [
    problem(
      'VERBO-S008',
      at(file.path, lineOf(source.code, declared.node.start)),
      `${declared.name} tem os métodos públicos ${methods.join(', ') || '(nenhum)'}; deve ter só ${method}().`,
      `Um caso de uso por ${file.folder?.role ?? 'classe'}: divida em outra classe, ou torne o resto private.`,
    ),
  ];
}

/** VERBO-S008: um export por arquivo, com o nome do arquivo; services e handlers com um método público. */
export function classProblems(project: AppProject): Problem[] {
  return roleSources(project).flatMap(({ file, source, rule }) => {
    if (!rule.exports) return [];
    const method = SINGLE_METHOD[file.folder.role];
    return [
      ...exportProblems(file, source, rule.exports.shape, rule.exports.suffix),
      ...(method ? methodProblems(file, source, method) : []),
    ];
  });
}
