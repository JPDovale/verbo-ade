import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { roleOf, type AppFile, type AppProject } from './project.js';

const LITERAL_HINT =
  'Só o adapter do fornecedor (e a montagem, que o escolhe) sabe dele: o resto do app lê o que o adapter declara pelo contrato (o id, o nome, o que ele oferece). A marca visual mora numa primitive.';

const FOLDER_HINT =
  'Nomeie o provider ou o módulo pela capacidade (o harness, os containers, a hospedagem do código), com o fornecedor só no nome do adapter.';

/** Onde o nome de um fornecedor pode aparecer: no adapter e nos mocks dele, na montagem e na marca (primitives). */
function mayName(file: AppFile | undefined): boolean {
  const role = roleOf(file);
  return (
    file === undefined ||
    file.entry ||
    role === 'adapter' ||
    role === 'mock' ||
    role === 'primitive'
  );
}

/** O identificador é a chave (não calculada) de uma propriedade: `{ codex: … }`. */
function isKey(node: AstNode, parent: AstNode | undefined): boolean {
  if (node.type !== 'Identifier' || !isNode(parent)) return false;
  const keyed = parent.type === 'Property' || parent.type === 'TSPropertySignature';
  return keyed && parent['key'] === node && parent['computed'] !== true;
}

/** O nome do fornecedor que o nó escreve: um texto (`'codex'`) ou uma chave (`{ codex: … }`). */
function vendorOf(
  node: AstNode,
  parent: AstNode | undefined,
  vendors: ReadonlySet<string>,
): string | undefined {
  const written = node.type === 'Literal' ? node['value'] : isKey(node, parent) && node['name'];
  return typeof written === 'string' && vendors.has(written) ? written : undefined;
}

function literalProblems(source: SourceFile, vendors: ReadonlySet<string>): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node, ancestors) => {
    const vendor = vendorOf(node, ancestors.at(-1), vendors);
    if (vendor === undefined) return;
    found.push(
      problem(
        'VERBO-S021',
        at(source.path, lineOf(source.code, node.start)),
        `O fornecedor ${vendor} aparece fora do adapter dele.`,
        LITERAL_HINT,
      ),
    );
  });
  return found;
}

/** A pasta do provider ou do módulo de um arquivo, quando ela leva o nome de um fornecedor. */
function vendorFolder(file: AppFile, vendors: ReadonlySet<string>): string | undefined {
  const wildcard = file.folder?.wildcard;
  if (wildcard === undefined || !vendors.has(wildcard)) return undefined;
  const parts = file.path.split('/');
  const index = parts.findIndex(
    (part, position) =>
      part === wildcard &&
      (parts[position - 1] === 'providers' || parts[position - 1] === 'modules'),
  );
  return index < 0 ? undefined : parts.slice(0, index + 1).join('/');
}

function folderProblems(project: AppProject, vendors: ReadonlySet<string>): Problem[] {
  const folders = new Set(
    project.files.flatMap((file) => {
      const folder = vendorFolder(file, vendors);
      return folder === undefined ? [] : [folder];
    }),
  );
  return [...folders]
    .toSorted()
    .map((folder) =>
      problem(
        'VERBO-S021',
        folder,
        `A pasta leva o nome de um fornecedor (${folder.split('/').at(-1) ?? folder}).`,
        FOLDER_HINT,
      ),
    );
}

/**
 * VERBO-S021: os fornecedores (`vendors` no manifesto: os harnesses, o GitHub, o docker…) só
 * aparecem nos adapters deles, nos mocks, na montagem e na marca. Nenhum provider ou módulo leva o
 * nome de um: o contrato é a capacidade, e cada fornecedor é um adapter dela.
 */
export function vendorProblems(project: AppProject): Problem[] {
  const vendors = new Set(project.manifest.app.vendors ?? []);
  if (vendors.size === 0) return [];
  return [
    ...folderProblems(project, vendors),
    ...[...project.sources.values()]
      .filter((source) => !mayName(project.byPath.get(source.path)))
      .flatMap((source) => literalProblems(source, vendors)),
  ];
}
