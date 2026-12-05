import { at, problem, type Problem } from '../shared/problem.js';
import { lineOf, nameOf, walk, type SourceFile } from '../shared/source.js';
import { constructorParams, valueExports } from './exports.js';
import { roleSources, type AppProject } from './project.js';

/** Classes que só a montagem cria: o resto as recebe pelo construtor. */
const INJECTED = /(?:Adapter|Service|Handler|Mock|Provider|Repository)$/;

/** O que cada papel pode receber no construtor (pelo nome do tipo), e como isso se diz. */
const ACCEPTS: Readonly<
  Partial<Record<string, { readonly types: RegExp; readonly receives: string }>>
> = {
  service: {
    types: /(?:Provider|Repository|Service|Port)$/,
    receives:
      'providers (a interface, nunca o adapter), repositories, services e as portas de outros módulos',
  },
  handler: { types: /Service$/, receives: 'services' },
  repository: { types: /Provider$/, receives: 'providers (a interface, nunca o adapter)' },
};

function creations(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    if (node.type !== 'NewExpression') return;
    const name = nameOf(node['callee']);
    if (name === undefined || !INJECTED.test(name)) return;
    found.push(
      problem(
        'VERBO-S007',
        at(source.path, lineOf(source.code, node.start)),
        `new ${name}(): dependência criada à mão.`,
        'Receba-a pelo construtor; só a montagem (src/main/index.ts, src/server/index.ts) cria adapters, services e handlers.',
      ),
    );
  });
  return found;
}

function parameterProblems(source: SourceFile, role: string): Problem[] {
  const accepts = ACCEPTS[role];
  const declared = valueExports(source).find((item) => item.kind === 'class');
  if (!accepts || !declared) return [];
  return constructorParams(declared.node)
    .filter((param) => param.type === undefined || !accepts.types.test(param.type))
    .map((param) =>
      problem(
        'VERBO-S007',
        at(source.path, lineOf(source.code, param.start)),
        `${declared.name} recebe ${param.name}: ${param.type ?? '(sem tipo)'}.`,
        `Um ${role} recebe só ${accepts.receives}.`,
      ),
    );
}

/** VERBO-S007: injeção pelo construtor; `new` de adapter, service e handler só na montagem. */
export function injectionProblems(project: AppProject): Problem[] {
  return roleSources(project).flatMap(({ file, source }) => [
    ...creations(source),
    ...parameterProblems(source, file.folder.role),
  ]);
}
