import { at, problem, type Problem } from '../shared/problem.js';
import { memberReads } from './references.js';
import { roleOf, type AppProject } from './project.js';

const BRIDGE = new Set(['window.verbo']);
const LEGACY = new Set(['window.electron', 'window.api']);

/** VERBO-S013: o renderer fala com o main só por `window.verbo`, e só dentro dos hooks. */
export function windowProblems(project: AppProject): Problem[] {
  return project.files.flatMap((file) => {
    const source = project.sources.get(file.path);
    if (!source || file.zone !== 'renderer') return [];
    const legacy = memberReads(source, LEGACY).map((read) =>
      problem(
        'VERBO-S013',
        at(file.path, read.line),
        `${read.name} não existe: a ponte é window.verbo.`,
        'Use um hook que chame window.verbo.<módulo>.<operação>().',
      ),
    );
    const outside = roleOf(file) === 'hook' ? [] : memberReads(source, BRIDGE);
    return [
      ...legacy,
      ...outside.map((read) =>
        problem(
          'VERBO-S013',
          at(file.path, read.line),
          'window.verbo usado fora de um hook.',
          'Chame a ponte num hook (renderer/src/modules/<módulo>/hooks) e use o hook aqui.',
        ),
      ),
    ];
  });
}
