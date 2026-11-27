import { at, problem, type Problem } from '../shared/problem.js';
import { lineOf, nodes, topLevel, walk, type AstNode, type SourceFile } from '../shared/source.js';

function declarationOf(node: AstNode): AstNode {
  const inner = node['declaration'];
  return node.type === 'ExportNamedDeclaration' && typeof inner === 'object' && inner !== null
    ? (inner as AstNode)
    : node;
}

function moduleLets(source: SourceFile): Problem[] {
  return topLevel(source)
    .map(declarationOf)
    .filter((node) => node.type === 'VariableDeclaration' && node['kind'] !== 'const')
    .map((node) =>
      problem(
        'VERBO-S009',
        at(source.path, lineOf(source.code, node.start)),
        `${String(node['kind'])} no nível do módulo: estado que sobrevive entre chamadas.`,
        'Use const (com valor imutável) ou passe o estado por parâmetro.',
      ),
    );
}

function mutableStatics(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    if (node.type !== 'ClassBody') return;
    nodes(node['body'])
      .filter(
        (member) =>
          member.type === 'PropertyDefinition' &&
          member['static'] === true &&
          member['readonly'] !== true,
      )
      .forEach((member) =>
        found.push(
          problem(
            'VERBO-S009',
            at(source.path, lineOf(source.code, member.start)),
            'Campo estático mutável: estado que sobrevive entre chamadas.',
            'Marque como static readonly, ou leve o estado para uma instância injetada.',
          ),
        ),
      );
  });
  return found;
}

/** VERBO-S009: sem `let`/`var` no nível do módulo e sem campo estático mutável. */
export function stateProblems(source: SourceFile): Problem[] {
  return [...moduleLets(source), ...mutableStatics(source)];
}
