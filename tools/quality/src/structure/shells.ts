import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, walk, type AstNode, type SourceFile } from '../shared/source.js';

/** Os shells pelo nome ou pelo caminho: escolher um é decidir o sistema. */
const SHELLS = new Set([
  'sh',
  'bash',
  'zsh',
  'fish',
  'dash',
  '/bin/sh',
  '/bin/bash',
  '/bin/zsh',
  '/usr/bin/env',
  'cmd',
  'cmd.exe',
  'powershell',
  'powershell.exe',
  'pwsh',
]);

const HINT =
  'Nada de script gerado nem de shell escolhido no código: o comando passa pelo provider de processos (que roda o programa com os argumentos), e o shell de um terminal vem da montagem.';

/** O texto do nó, quando ele é um texto: o literal ou o começo de um template. */
function textOf(node: AstNode): string | undefined {
  if (node.type === 'Literal' && typeof node['value'] === 'string') return node['value'];
  if (node.type !== 'TemplateLiteral') return undefined;
  const [first] = Array.isArray(node['quasis']) ? (node['quasis'] as unknown[]) : [];
  if (!isNode(first)) return undefined;
  const value: unknown = first['value'];
  const cooked: unknown =
    typeof value === 'object' && value !== null && 'cooked' in value ? value.cooked : undefined;
  return typeof cooked === 'string' ? cooked : undefined;
}

/** O que o texto faz de shell: escolhe um, ou é um script (`#!…`). */
function shellOf(text: string): string | undefined {
  if (text.startsWith('#!')) return 'um script com shebang';
  return SHELLS.has(text) ? `o shell ${text}` : undefined;
}

/**
 * VERBO-S023: fora da montagem e do renderer, o código não escolhe um shell nem gera script de
 * shell (`#!/bin/sh`, `'sh'`, `'cmd.exe'`…): isso só roda num sistema e esconde o que o comando
 * faz. Comando passa pelo provider de processos, com o programa e os argumentos.
 */
export function shellProblems(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const text = textOf(node);
    const shell = text === undefined ? undefined : shellOf(text);
    if (shell === undefined) return;
    found.push(
      problem(
        'VERBO-S023',
        at(source.path, lineOf(source.code, node.start)),
        `O código usa ${shell}.`,
        HINT,
      ),
    );
  });
  return found;
}
