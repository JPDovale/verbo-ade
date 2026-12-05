import { at, problem, type Problem } from '../shared/problem.js';
import {
  isNode,
  lineOf,
  nameOf,
  nodes,
  walk,
  type AstNode,
  type SourceFile,
} from '../shared/source.js';
import type { AppProject } from './project.js';

/** Os módulos do Node que gravam no disco. */
const FS_MODULES = new Set(['node:fs', 'fs', 'node:fs/promises', 'fs/promises']);

/** As funções que gravam um arquivo (inteiro, no fim, ou copiado de outro). */
const WRITES = new Set([
  'writeFileSync',
  'writeFile',
  'appendFileSync',
  'appendFile',
  'createWriteStream',
  'copyFileSync',
  'copyFile',
  'cpSync',
  'cp',
]);

/** As que gravam o arquivo inteiro: mesmo onde se grava, só num temporário novo (`flag: 'wx'`). */
const WHOLE = new Set(['writeFileSync', 'writeFile']);

const OUTSIDE_HINT =
  'Arquivo se grava pelo provider de documentos (ou pelo de segredos), que troca o arquivo inteiro de uma vez. Um adapter que precisa gravar fora da raiz dele entra em app.writers no manifesto, com o motivo.';

const ATOMIC_HINT =
  "Grave um temporário novo ao lado (`flag: 'wx'`), forçado ao disco, e renomeie por cima: quem lê vê o antigo ou o novo, nunca a metade.";

/** Como o arquivo chama as funções de gravação: pelo nome importado, ou pelo módulo inteiro (`fs.`). */
interface FsNames {
  /** O nome local → a função importada. */
  readonly named: ReadonlyMap<string, string>;
  /** Os nomes locais do módulo inteiro (`import * as fs`, `import fs`). */
  readonly modules: ReadonlySet<string>;
  /** Os imports das funções de gravação, com a linha. */
  readonly imports: readonly { readonly name: string; readonly line: number }[];
}

function fsNames(source: SourceFile): FsNames {
  const named = new Map<string, string>();
  const modules = new Set<string>();
  const imports: { name: string; line: number }[] = [];
  nodes(source.program['body'])
    .filter((node) => node.type === 'ImportDeclaration' && node['importKind'] !== 'type')
    .filter((node) => {
      const from = node['source'];
      return isNode(from) && typeof from['value'] === 'string' && FS_MODULES.has(from['value']);
    })
    .flatMap((node) => nodes(node['specifiers']))
    .forEach((specifier) => {
      const local = nameOf(specifier['local']);
      if (local === undefined) return;
      if (specifier.type !== 'ImportSpecifier') return void modules.add(local);
      const imported = nameOf(specifier['imported']);
      if (imported === undefined || !WRITES.has(imported)) return;
      named.set(local, imported);
      imports.push({ name: imported, line: lineOf(source.code, specifier.start) });
    });
  return { named, modules, imports };
}

/** A função de gravação que o nó chama, pelo nome (`writeFileSync`) ou pelo módulo (`fs.writeFile`). */
function writeOf(node: AstNode, names: FsNames): string | undefined {
  const direct = nameOf(node);
  if (direct !== undefined) return names.named.get(direct);
  if (node.type !== 'MemberExpression' || node['computed'] === true) return undefined;
  const object = nameOf(node['object']);
  const property = nameOf(node['property']);
  if (object === undefined || !names.modules.has(object) || property === undefined)
    return undefined;
  return WRITES.has(property) ? property : undefined;
}

/** Se a chamada grava num temporário novo: o terceiro argumento é `{ …, flag: 'wx' }`. */
function exclusive(call: AstNode): boolean {
  const options = nodes(call['arguments'])[2];
  if (options?.type !== 'ObjectExpression') return false;
  return nodes(options['properties']).some((property) => {
    const value = property['value'];
    return (
      nameOf(property['key']) === 'flag' &&
      isNode(value) &&
      value.type === 'Literal' &&
      value['value'] === 'wx'
    );
  });
}

function located(source: SourceFile, line: number, message: string, hint: string): Problem {
  return problem('VERBO-S024', at(source.path, line), message, hint);
}

/** Num arquivo que pode gravar: as gravações do arquivo inteiro sem o temporário novo. */
function atomicProblems(source: SourceFile, names: FsNames): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const callee = node['callee'];
    if (node.type !== 'CallExpression' || !isNode(callee)) return;
    const name = writeOf(callee, names);
    if (name === undefined || !WHOLE.has(name) || exclusive(node)) return;
    found.push(
      located(
        source,
        lineOf(source.code, node.start),
        `${name} grava por cima do arquivo, sem o temporário novo (flag 'wx').`,
        ATOMIC_HINT,
      ),
    );
  });
  return found;
}

/** Fora dos que gravam: cada import de uma função de gravação, e cada uso dela pelo módulo. */
function outsideProblems(source: SourceFile, names: FsNames): Problem[] {
  const used: Problem[] = [];
  walk(source.program, (node) => {
    if (node.type !== 'MemberExpression') return;
    const name = writeOf(node, names);
    if (name === undefined) return;
    used.push(
      located(
        source,
        lineOf(source.code, node.start),
        `O arquivo grava no disco (${name}) sem estar em app.writers.`,
        OUTSIDE_HINT,
      ),
    );
  });
  return [
    ...names.imports.map((item) =>
      located(
        source,
        item.line,
        `O arquivo grava no disco (${item.name}) sem estar em app.writers.`,
        OUTSIDE_HINT,
      ),
    ),
    ...used,
  ];
}

/**
 * VERBO-S024: só grava arquivo quem o manifesto lista em `app.writers` (o adapter de documentos, o
 * de segredos e os adapters que gravam fora de uma raiz, cada um com o motivo). Fora deles, nada de
 * `writeFileSync`, `writeFile`, `appendFileSync`, `createWriteStream`, `copyFileSync`… Neles, o
 * arquivo inteiro só se grava num temporário novo (`flag: 'wx'`), que depois é renomeado por cima:
 * um processo que cai no meio nunca deixa a metade de um arquivo.
 */
export function writeProblems(project: AppProject): Problem[] {
  const writers = project.manifest.app.writers ?? {};
  const missing = Object.keys(writers)
    .filter((path) => !project.sources.has(path))
    .map((path) =>
      problem(
        'VERBO-S024',
        '.quality/quality.json',
        `${path} está em app.writers, mas não é um arquivo de código do app.`,
        'Remova a declaração, ou corrija o caminho.',
      ),
    );
  return [
    ...missing,
    ...[...project.sources.values()].flatMap((source) => {
      const names = fsNames(source);
      return source.path in writers
        ? atomicProblems(source, names)
        : outsideProblems(source, names);
    }),
  ];
}
