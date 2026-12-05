import { posix } from 'node:path';
import { pascal } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nameOf, type AstNode, type SourceFile } from '../shared/source.js';
import { classMembers, superName, valueExports } from './exports.js';
import { roleSources, type AppFile, type AppProject } from './project.js';

/** O provider da pasta (`main/shared/providers/<n>`) de um arquivo de provider, adapter ou mock. */
function providerName(file: AppFile): string {
  const folder =
    file.folder?.role === 'provider'
      ? posix.dirname(file.inner)
      : posix.dirname(posix.dirname(file.inner));
  return `${pascal(posix.basename(folder))}Provider`;
}

/** O nome do tipo referenciado (`Result<…>` → `Result`); undefined para outro tipo. */
function referenceName(type: unknown): string | undefined {
  return isNode(type) && type.type === 'TSTypeReference' ? nameOf(type['typeName']) : undefined;
}

function firstTypeArgument(type: AstNode): unknown {
  const args = type['typeArguments'];
  return isNode(args) && Array.isArray(args['params']) ? (args['params'][0] as unknown) : undefined;
}

function returnsResult(member: AstNode): boolean {
  const value = member['value'];
  const annotation = isNode(value) ? value['returnType'] : undefined;
  const type = isNode(annotation) ? annotation['typeAnnotation'] : undefined;
  const name = referenceName(type);
  if (name === 'Result') return true;
  return name === 'Promise' && isNode(type) && referenceName(firstTypeArgument(type)) === 'Result';
}

function contractProblems(file: AppFile, source: SourceFile): Problem[] {
  const declared = valueExports(source).find((item) => item.kind === 'class');
  if (!declared) return [];
  const members = classMembers(declared.node).filter((member) => member.type.includes('Method'));
  const notAbstract =
    declared.node['abstract'] !== true ||
    members.some((member) => member.type !== 'TSAbstractMethodDefinition');
  const problems = notAbstract
    ? [
        problem(
          'VERBO-S005',
          file.path,
          `${declared.name} é a interface da integração: classe abstrata, só com métodos abstratos.`,
          'A implementação mora no adapter da pasta adapters/.',
        ),
      ]
    : [];
  return [
    ...problems,
    ...members
      .filter((member) => !returnsResult(member))
      .map((member) =>
        problem(
          'VERBO-S005',
          at(file.path, lineOf(source.code, member.start)),
          `${nameOf(member['key']) ?? 'O método'}() não retorna Result.`,
          'Falhar faz parte do contrato de uma integração: retorne Result<…, AppError> (ou Promise<Result<…>>).',
        ),
      ),
  ];
}

function implementationProblems(file: AppFile, source: SourceFile): Problem[] {
  const declared = valueExports(source).find((item) => item.kind === 'class');
  const expected = providerName(file);
  if (!declared || superName(declared.node) === expected) return [];
  return [
    problem(
      'VERBO-S005',
      file.path,
      `${declared.name} precisa estender ${expected}.`,
      `Um ${file.folder?.role ?? 'adapter'} implementa o provider da própria pasta: class … extends ${expected}.`,
    ),
  ];
}

function adapterCount(project: AppProject): Problem[] {
  const providers = project.files.filter((file) => file.folder?.role === 'provider' && !file.spec);
  return providers.flatMap((provider) => {
    const folder = posix.dirname(provider.path);
    const adapters = project.files.filter(
      (file) =>
        file.folder?.role === 'adapter' &&
        !file.spec &&
        posix.dirname(posix.dirname(file.path)) === folder,
    );
    if (adapters.length > 0) return [];
    return [
      problem(
        'VERBO-S005',
        provider.path,
        'O provider não tem adapter.',
        'Cada provider tem ao menos um adapter, em adapters/<biblioteca>.adapter.ts: uma interface, uma implementação por biblioteca.',
      ),
    ];
  });
}

/** VERBO-S005: cada integração é um provider abstrato com adapters (e mocks) que o estendem. */
export function providerProblems(project: AppProject): Problem[] {
  return [
    ...adapterCount(project),
    ...roleSources(project).flatMap(({ file, source }) => {
      if (file.folder.role === 'provider') return contractProblems(file, source);
      if (file.folder.role === 'adapter' || file.folder.role === 'mock')
        return implementationProblems(file, source);
      return [];
    }),
  ];
}
