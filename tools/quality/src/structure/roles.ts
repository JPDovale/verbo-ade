import { posix } from 'node:path';
import { resolveImport } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import { ROLES } from '../shared/roles.js';
import { importsOf } from '../shared/source.js';
import { roleOf, roleSources, type AppFile, type AppProject } from './project.js';

/** A pasta de um provider (`main/shared/providers/<n>`) de um adapter ou mock. */
function providerFolder(file: AppFile): string {
  return posix.dirname(posix.dirname(file.inner));
}

function describeTarget(target: AppFile | undefined): string {
  if (!target) return 'um arquivo fora das pastas declaradas';
  if (target.entry) return 'uma entrada';
  return roleOf(target) ?? 'um arquivo fora das pastas declaradas';
}

/** O adapter e o mock só falam com o próprio provider. */
function foreignProvider(file: AppFile, target: AppFile): boolean {
  const role = roleOf(file);
  if ((role !== 'adapter' && role !== 'mock') || roleOf(target) !== 'provider') return false;
  return posix.dirname(target.inner) !== providerFolder(file);
}

/** VERBO-S006: cada papel importa só os papéis abaixo dele (e adapter/mock, o próprio provider). */
export function roleImportProblems(project: AppProject): Problem[] {
  const files = new Set(project.byPath.keys());
  return roleSources(project).flatMap(({ file, source, rule }) =>
    importsOf(source).flatMap((use) => {
      const path = resolveImport(file.path, use.specifier, files);
      if (path === undefined) return [];
      const target = project.byPath.get(path);
      const role = roleOf(target);
      const allowed =
        target !== undefined && !target.entry && role !== undefined && rule.imports.includes(role);
      if (allowed && !foreignProvider(file, target)) return [];
      return [
        problem(
          'VERBO-S006',
          at(file.path, use.line),
          `${file.folder.role} não importa ${describeTarget(target)} (${path}).`,
          allowed
            ? 'Um adapter (ou mock) implementa só o provider da própria pasta.'
            : `${file.folder.role} importa só: ${ROLES[file.folder.role].imports.join(', ') || 'nada'}.`,
        ),
      ];
    }),
  );
}
