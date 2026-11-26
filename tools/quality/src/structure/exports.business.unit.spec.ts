import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type AstNode, type SourceFile } from '../shared/source.js';
import { classMembers, constructorParams, superName, valueExports } from './exports.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'imago-exports-'));
  roots.push(root);
  writeFileSync(join(root, 'x.ts'), code);
  return readSource(root, 'x.ts');
}

function summary(source: SourceFile) {
  return valueExports(source).map((item) => ({
    name: item.name,
    kind: item.kind,
    line: item.line,
    node: item.node.type,
  }));
}

function node(type: string, fields: Readonly<Record<string, unknown>> = {}): AstNode {
  return { type, start: 0, end: 0, ...fields };
}

function classWith(members: readonly AstNode[]): AstNode {
  return node('ClassDeclaration', { body: node('ClassBody', { body: members }) });
}

describe('valueExports', () => {
  test('[EXPORT-BUS-U01] declarations are exported with their name, kind and line', () => {
    const source = sourceOf(
      [
        'export const a = 1,',
        '  b = 2;',
        'export function f() {}',
        'export class K {}',
        'export enum E { A }',
        '',
      ].join('\n'),
    );
    expect(summary(source)).toStrictEqual([
      { name: 'a', kind: 'value', line: 1, node: 'VariableDeclarator' },
      { name: 'b', kind: 'value', line: 1, node: 'VariableDeclarator' },
      { name: 'f', kind: 'function', line: 3, node: 'FunctionDeclaration' },
      { name: 'K', kind: 'class', line: 4, node: 'ClassDeclaration' },
      { name: 'E', kind: 'value', line: 5, node: 'TSEnumDeclaration' },
    ]);
  });

  test('[EXPORT-BUS-U02] default and star exports get the names default and *', () => {
    const source = sourceOf(
      ["export * from './a';", "export * as ns from './b';", 'export default 1;', ''].join('\n'),
    );
    expect(summary(source)).toStrictEqual([
      { name: '*', kind: 'value', line: 1, node: 'ExportAllDeclaration' },
      { name: '*', kind: 'value', line: 2, node: 'ExportAllDeclaration' },
      { name: 'default', kind: 'value', line: 3, node: 'ExportDefaultDeclaration' },
    ]);
  });

  test('[EXPORT-BUS-U03] interfaces, type aliases and type-only specifiers are left out', () => {
    const source = sourceOf(
      [
        'interface I {}',
        'type T = string;',
        'const v = 1;',
        'export interface J {}',
        'export type U = number;',
        'export type { I };',
        'export { type T, v };',
        '',
      ].join('\n'),
    );
    expect(summary(source)).toStrictEqual([
      { name: 'v', kind: 'value', line: 7, node: 'ExportSpecifier' },
    ]);
  });

  test('[EXPORT-BUS-U04] a list of exports gives the exported names, at the line of the list', () => {
    const source = sourceOf(
      ['const z = 1;', 'export {', '  z as x,', '  z,', "  z as 'quoted',", '};', ''].join('\n'),
    );
    expect(summary(source)).toStrictEqual([
      { name: 'x', kind: 'value', line: 2, node: 'ExportSpecifier' },
      { name: 'z', kind: 'value', line: 2, node: 'ExportSpecifier' },
      { name: '', kind: 'value', line: 2, node: 'ExportSpecifier' },
    ]);
  });

  test('[EXPORT-BUS-U05] declarations without a plain name are exported with an empty name', () => {
    const source = sourceOf(
      ['const o = { c: 1 };', 'export const { c } = o;', 'export namespace N.M {}', ''].join('\n'),
    );
    expect(summary(source)).toStrictEqual([
      { name: '', kind: 'value', line: 2, node: 'VariableDeclarator' },
      { name: '', kind: 'value', line: 3, node: 'TSModuleDeclaration' },
    ]);
  });

  test('[EXPORT-BUS-U06] statements that are not exports are ignored', () => {
    const source = sourceOf(
      ["import { b } from './b';", 'const a = 1;', 'function f() {}', 'class K {}', ''].join('\n'),
    );
    expect(summary(source)).toStrictEqual([]);
  });
});

describe('classMembers', () => {
  test('[EXPORT-BUS-U07] the members of a class body, in order', () => {
    const source = sourceOf(
      ['export class K {', '  a = 1;', '  constructor() {}', '  run() {}', '}', ''].join('\n'),
    );
    expect(
      valueExports(source).map((item) =>
        classMembers(item.node).map((member) => [member.type, member['kind']]),
      ),
    ).toStrictEqual([
      [
        ['PropertyDefinition', undefined],
        ['MethodDefinition', 'constructor'],
        ['MethodDefinition', 'method'],
      ],
    ]);
  });

  test('[EXPORT-BUS-U08] a node without a body has no members', () => {
    expect(classMembers(node('Identifier', { body: 'x' }))).toStrictEqual([]);
    expect(classMembers(node('Identifier'))).toStrictEqual([]);
  });
});

describe('superName', () => {
  test('[EXPORT-BUS-U09] the name of the parent class, only when it is a plain name', () => {
    const source = sourceOf(
      [
        'export class A extends B {}',
        'export class C extends mixin(D) {}',
        'export class E extends ns.F {}',
        'export class G {}',
        '',
      ].join('\n'),
    );
    expect(valueExports(source).map((item) => superName(item.node))).toStrictEqual([
      'B',
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('constructorParams', () => {
  test('[EXPORT-BUS-U10] each constructor parameter with its name, type and start', () => {
    const code = [
      'export class K {',
      '  run(z: Z) {}',
      '  get v() { return 1; }',
      '  constructor(',
      '    private readonly b: Bar<Baz>,',
      '    { x }: O,',
      '    c = 1,',
      '    d: string,',
      '    e: ns.T,',
      '    f,',
      '  ) {}',
      '}',
      '',
    ].join('\n');
    expect(valueExports(sourceOf(code)).map((item) => constructorParams(item.node))).toStrictEqual([
      [
        { name: 'b', type: 'Bar', start: code.indexOf('b: Bar') },
        { name: '', type: 'O', start: code.indexOf('{ x }') },
        { name: '', type: undefined, start: code.indexOf('c = 1') },
        { name: 'd', type: undefined, start: code.indexOf('d: string') },
        { name: 'e', type: undefined, start: code.indexOf('e: ns.T') },
        { name: 'f', type: undefined, start: code.indexOf('f,') },
      ],
    ]);
  });

  test('[EXPORT-BUS-U11] a class without a constructor has no parameters', () => {
    const source = sourceOf(['export class K {', '  run(z: Z) {}', '}', ''].join('\n'));
    expect(valueExports(source).map((item) => constructorParams(item.node))).toStrictEqual([[]]);
  });

  test('[EXPORT-BUS-U12] only a method of kind constructor, with a function, is the constructor', () => {
    const param = node('Identifier', { name: 'a', start: 4 });
    const fn = node('FunctionExpression', { params: [param] });
    expect(
      constructorParams(
        classWith([node('PropertyDefinition', { kind: 'constructor', value: fn })]),
      ),
    ).toStrictEqual([]);
    expect(
      constructorParams(classWith([node('MethodDefinition', { kind: 'constructor' })])),
    ).toStrictEqual([]);
    expect(
      constructorParams(classWith([node('MethodDefinition', { kind: 'constructor', value: fn })])),
    ).toStrictEqual([{ name: 'a', type: undefined, start: 4 }]);
  });

  test('[EXPORT-BUS-U13] only a parameter property is unwrapped and only a type reference is a type', () => {
    const inner = node('Identifier', { name: 'z', start: 9 });
    const typeName = node('Identifier', { name: 'Q' });
    const query = node('TSTypeAnnotation', { typeAnnotation: node('TSTypeQuery', { typeName }) });
    const params = [
      node('TSParameterProperty', { start: 2 }),
      node('Identifier', { name: 'a', start: 5, parameter: inner }),
      node('Identifier', { name: 'q', start: 7, typeAnnotation: query }),
    ];
    const fn = node('FunctionExpression', { params });
    expect(
      constructorParams(classWith([node('MethodDefinition', { kind: 'constructor', value: fn })])),
    ).toStrictEqual([
      { name: '', type: undefined, start: 2 },
      { name: 'a', type: undefined, start: 5 },
      { name: 'q', type: undefined, start: 7 },
    ]);
  });
});
