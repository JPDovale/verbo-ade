import { at, problem, type Problem } from '../shared/problem.js';
import { memberReads } from './references.js';
import { roleOf, type AppProject } from './project.js';

const BRIDGE = new Set(['window.imago']);
const LEGACY = new Set(['window.electron', 'window.api']);

/** IMAGO-S013: o renderer fala com o main só por `window.imago`, e só dentro dos hooks. */
export function windowProblems(project: AppProject): Problem[] {
  return project.files.flatMap((file) => {
    const source = project.sources.get(file.path);
    if (!source || file.zone !== 'renderer') return [];
    const legacy = memberReads(source, LEGACY).map((read) =>
      problem(
        'IMAGO-S013',
        at(file.path, read.line),
        `${read.name} não existe: a ponte é window.imago.`,
        'Use um hook que chame window.imago.<módulo>.<operação>().',
      ),
    );
    const outside = roleOf(file) === 'hook' ? [] : memberReads(source, BRIDGE);
    return [
      ...legacy,
      ...outside.map((read) =>
        problem(
          'IMAGO-S013',
          at(file.path, read.line),
          'window.imago usado fora de um hook.',
          'Chame a ponte num hook (renderer/src/modules/<módulo>/hooks) e use o hook aqui.',
        ),
      ),
    ];
  });
}
