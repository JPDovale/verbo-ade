import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nodes, walk, type SourceFile } from '../shared/source.js';

/** As chamadas de processo que seguram o event loop até o programa sair. */
const BLOCKING = new Set(['execFileSync', 'execSync', 'spawnSync']);

const MODULES = new Set(['node:child_process', 'child_process']);

const HINT =
  'Um processo síncrono trava o servidor inteiro enquanto roda: use a versão assíncrona (execFile, spawn) com prazo (`timeout`), atrás de um provider. Uma chamada síncrona curta só existe na montagem, sempre com prazo.';

/** O nome lido: o de um `Identifier` ou a propriedade de um acesso (`cp.execSync`). */
function nameIn(value: unknown): string | undefined {
  if (!isNode(value)) return undefined;
  if (value.type === 'Identifier' && typeof value['name'] === 'string') return value['name'];
  return undefined;
}

/**
 * VERBO-S026: fora da montagem, nada de `execFileSync`, `execSync` nem `spawnSync` (importados do
 * `child_process` ou lidos de um namespace dele): o servidor atende todo mundo num event loop só, e um
 * programa que demora (um git num repositório grande, um `ps` preso) o travaria. Processo é assíncrono
 * e com prazo.
 */
export function blockingProblems(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  const report = (offset: number, name: string): void => {
    found.push(
      problem(
        'VERBO-S026',
        at(source.path, lineOf(source.code, offset)),
        `O código chama ${name}, que segura o processo até o programa sair.`,
        HINT,
      ),
    );
  };
  nodes(source.program['body'])
    .filter((node) => node.type === 'ImportDeclaration')
    .filter((node) => {
      const from = node['source'];
      return isNode(from) && typeof from['value'] === 'string' && MODULES.has(from['value']);
    })
    .flatMap((node) => nodes(node['specifiers']))
    .forEach((specifier) => {
      const name = nameIn(specifier['imported']);
      if (specifier.type === 'ImportSpecifier' && name !== undefined && BLOCKING.has(name))
        report(specifier.start, name);
    });
  walk(source.program, (node) => {
    if (node.type !== 'MemberExpression' || node['computed'] === true) return;
    const name = nameIn(node['property']);
    if (name !== undefined && BLOCKING.has(name)) report(node.start, name);
  });
  return found;
}
