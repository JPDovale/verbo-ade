import { at, problem, type Problem } from '../shared/problem.js';
import { lineOf, walk, type SourceFile } from '../shared/source.js';
import { roleSources, type AppProject } from './project.js';

/** O relógio que relê de tempos em tempos (um `requestAnimationFrame` desenha, não relê). */
const CLOCKS = new Set(['setInterval', 'setTimeout']);

const HINT =
  'O estado do app chega pelos eventos do servidor (o store dos recursos, em renderer/src/shared/hooks): assine o evento do recurso. Uma medida de fora do app (sem evento) passa pela amostragem declarada em app.timers de .quality/quality.json.';

function clockProblems(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const name = node.type === 'Identifier' ? node['name'] : undefined;
    if (typeof name !== 'string' || !CLOCKS.has(name)) return;
    found.push(
      problem(
        'VERBO-S028',
        at(source.path, lineOf(source.code, node.start)),
        `O hook usa ${name}: um laço de releitura.`,
        HINT,
      ),
    );
  });
  return found;
}

/**
 * VERBO-S028: os hooks do renderer não releem por relógio (`setInterval`, `setTimeout`): o que muda
 * no servidor chega por evento. Só os hooks declarados em `app.timers` (a amostragem do que vem de
 * fora do app) têm relógio; um declarado que não existe (ou não é hook) é cobrado também.
 */
export function timerProblems(project: AppProject): Problem[] {
  const declared = new Set(project.manifest.app.timers ?? []);
  const hooks = roleSources(project).filter(({ file }) => file.folder.role === 'hook');
  const known = new Set(hooks.map(({ file }) => file.path));
  const stale = [...declared]
    .filter((path) => !known.has(path))
    .map((path) =>
      problem(
        'VERBO-S028',
        '.quality/quality.json',
        `app.timers declara ${path}, que não é um hook do renderer.`,
        'Tire a declaração, ou aponte o hook da amostragem.',
      ),
    );
  return [
    ...hooks
      .filter(({ file }) => !declared.has(file.path))
      .flatMap(({ source }) => clockProblems(source)),
    ...stale,
  ];
}
