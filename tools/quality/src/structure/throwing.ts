import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nodes, walk, type AstNode, type SourceFile } from '../shared/source.js';

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

const THROW_HINT =
  'Falha é parte do contrato: devolva `fail({ code, message })` (um `Result`), valide com `safeParse` e, onde uma biblioteca lança, pegue o erro num `try` em volta dela.';

const FLOATING_HINT =
  'Uma promessa disparada sem `await` que rejeita vira uma rejeição solta: use `background(tarefa, falhou)` ou `cycle(...)` do kernel, ou termine a cadeia com `.catch(...)` (ou `.then(ok, falhou)`).';

/** O nome de um `Identifier`, ou nada. */
function identifier(value: unknown): string | undefined {
  return isNode(value) && value.type === 'Identifier' && typeof value['name'] === 'string'
    ? value['name']
    : undefined;
}

/**
 * Se o nó está no bloco de um `try` com `catch`, na mesma função: o `catch` pega o que ele lançar.
 * Uma função no meio (um callback chamado depois) não conta como protegida.
 */
function guarded(node: AstNode, ancestors: readonly AstNode[]): boolean {
  const chain = [...ancestors, node];
  for (let index = chain.length - 1; index > 0; index -= 1) {
    const current = chain[index];
    const parent = chain[index - 1];
    if (current === undefined || parent === undefined || FUNCTIONS.has(current.type)) return false;
    if (parent.type === 'TryStatement' && parent['block'] === current && isNode(parent['handler']))
      return true;
  }
  return false;
}

/** Um `.parse(…)` que lança (o do zod, o `JSON.parse`); o `Date.parse` não lança. */
function isThrowingParse(node: AstNode): boolean {
  if (node.type !== 'CallExpression') return false;
  const callee = node['callee'];
  if (!isNode(callee) || callee.type !== 'MemberExpression' || callee['computed'] === true)
    return false;
  return identifier(callee['property']) === 'parse' && identifier(callee['object']) !== 'Date';
}

/** Se a cadeia de chamadas trata a rejeição: tem um `.catch(…)` ou um `.then(ok, falhou)`. */
function handled(call: unknown): boolean {
  if (!isNode(call) || call.type !== 'CallExpression') return false;
  const callee = call['callee'];
  if (!isNode(callee) || callee.type !== 'MemberExpression') return false;
  const name = identifier(callee['property']);
  if (name === 'catch') return true;
  if (name === 'then' && nodes(call['arguments']).length >= 2) return true;
  return handled(callee['object']);
}

/** Um `void chamada()` cuja rejeição ninguém trata. */
function isFloating(node: AstNode): boolean {
  if (node.type !== 'UnaryExpression' || node['operator'] !== 'void') return false;
  const argument = node['argument'];
  return isNode(argument) && argument.type === 'CallExpression' && !handled(argument);
}

/** O que a regra cobra no arquivo: as exceções (adapter, service, handler, repository) e as promessas soltas. */
export interface ThrowingScope {
  readonly exceptions: boolean;
  readonly floating: boolean;
}

/**
 * VERBO-S027: no servidor, falha não é exceção. Nos adapters, services, handlers e repositories,
 * nada de `throw` nem de `.parse(…)` que lança fora de um `try` com `catch` (na mesma função); em todo
 * o servidor, nada de promessa disparada com `void` sem tratar a rejeição (`.catch`, `.then(ok,
 * falhou)`, ou os helpers `background`/`cycle` do kernel).
 */
export function throwingProblems(source: SourceFile, scope: ThrowingScope): Problem[] {
  const found: Problem[] = [];
  const report = (node: AstNode, message: string, hint: string): void => {
    found.push(
      problem('VERBO-S027', at(source.path, lineOf(source.code, node.start)), message, hint),
    );
  };
  walk(source.program, (node, ancestors) => {
    if (scope.exceptions && node.type === 'ThrowStatement' && !guarded(node, ancestors))
      report(node, 'O código lança uma exceção.', THROW_HINT);
    if (scope.exceptions && isThrowingParse(node) && !guarded(node, ancestors))
      report(node, 'O código chama um .parse() que lança.', THROW_HINT);
    if (scope.floating && isFloating(node))
      report(node, 'Uma promessa é disparada sem tratar a rejeição.', FLOATING_HINT);
  });
  return found;
}
