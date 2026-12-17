import { posix } from 'node:path';
import { KEBAB, stemOf } from '../shared/paths.js';
import { problem, type Problem } from '../shared/problem.js';
import { ROLES } from '../shared/roles.js';
import { isRoleCode, matchFolder, type AppFile, type AppProject } from './project.js';

const SPEC_NAME =
  /^[a-z0-9-]+(?:\.[a-z]+)?\.(?:business|validation|contract|browser)\.(?:unit|e2e)\.spec\.tsx?$/;
const PLAIN_CODE = /^[a-z0-9-]+\.ts$/;
const ASSET_NAME = /^[a-z0-9-]+\.[a-z0-9]+$/;

function misplaced(file: AppFile): Problem[] {
  if (file.entry || file.folder) return [];
  return [
    problem(
      'VERBO-S001',
      file.path,
      `A pasta src/${posix.dirname(file.inner)} não está declarada em .quality/quality.json.`,
      'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
    ),
  ];
}

function wrongKind(file: AppFile): Problem[] {
  if (file.entry || !file.folder) return [];
  const asset = file.folder.role === 'asset' || file.folder.role === 'tokens';
  if (asset !== file.code) return [];
  return [
    problem(
      'VERBO-S001',
      file.path,
      asset
        ? 'Uma pasta de assets não guarda código.'
        : `A pasta ${file.folder.pattern} (${file.folder.role}) só guarda código.`,
      'Mova o arquivo para a pasta do tipo dele.',
    ),
  ];
}

function unusedDeclarations(project: AppProject): Problem[] {
  const folders = project.files.map((file) => posix.dirname(file.inner));
  return Object.keys(project.manifest.app.folders)
    .filter((pattern) => !folders.some((folder) => matchFolder(pattern, folder) !== null))
    .map((pattern) =>
      problem(
        'VERBO-S001',
        '.quality/quality.json',
        `A pasta ${pattern} está declarada, mas não existe arquivo nela.`,
        'Remova a declaração, ou crie o arquivo que mora ali.',
      ),
    );
}

function missingEntries(project: AppProject): Problem[] {
  return Object.keys(project.manifest.app.entries)
    .filter((entry) => !project.byPath.has(entry))
    .map((entry) =>
      problem(
        'VERBO-S001',
        '.quality/quality.json',
        `A entrada ${entry} está declarada, mas não existe.`,
        'Remova a declaração, ou crie a entrada.',
      ),
    );
}

function kebabFolders(file: AppFile): Problem[] {
  const segments = posix.dirname(file.inner).split('/');
  const bad = segments.find((segment) => !KEBAB.test(segment));
  if (bad === undefined) return [];
  return [
    problem(
      'VERBO-S002',
      file.path,
      `A pasta "${bad}" não está em kebab-case.`,
      'Renomeie a pasta em kebab-case (letras minúsculas, dígitos e hífens).',
    ),
  ];
}

/** O nome que o papel do arquivo exige, ou o problema do nome. */
function nameProblem(
  file: AppFile & { readonly folder: NonNullable<AppFile['folder']> },
): string | undefined {
  const name = posix.basename(file.path);
  const { suffix } = ROLES[file.folder.role];
  if (suffix === undefined)
    return PLAIN_CODE.test(name) ? undefined : 'Arquivos desta pasta se chamam <nome-em-kebab>.ts.';
  const stem = name.slice(0, -suffix.length);
  if (!name.endsWith(suffix) || !KEBAB.test(stem))
    return `Arquivos desta pasta se chamam <nome-em-kebab>${suffix}.`;
  if (file.folder.role === 'provider' && stem !== file.folder.wildcard)
    return `O provider da pasta se chama ${file.folder.wildcard ?? ''}${suffix}.`;
  if (file.folder.role === 'hook' && !stem.startsWith('use-'))
    return 'Hooks se chamam use-<nome>.hook.ts.';
  return undefined;
}

function assetNameProblem(name: string): string | undefined {
  return ASSET_NAME.test(name) ? undefined : 'Assets se chamam <nome-em-kebab>.<extensão>.';
}

function repeatsFolder(file: AppFile): boolean {
  const owner = file.folder?.wildcard;
  if (owner === undefined || file.folder?.role === 'provider') return false;
  const stem = stemOf(file.path);
  return stem === owner || stem.startsWith(`${owner}-`) || stem.endsWith(`-${owner}`);
}

function fileName(file: AppFile): Problem[] {
  if (file.entry || !file.folder) return [];
  const name = posix.basename(file.path);
  if (file.spec)
    return SPEC_NAME.test(name)
      ? []
      : [
          problem(
            'VERBO-S002',
            file.path,
            'O nome da spec não segue <alvo>.<categoria>.<nível>.spec.ts.',
            'Renomeie a spec com o nome do arquivo que ela testa.',
          ),
        ];
  const message = isRoleCode(file) ? nameProblem(file) : assetNameProblem(name);
  if (message) return [problem('VERBO-S002', file.path, message, 'Renomeie o arquivo.')];
  if (!repeatsFolder(file)) return [];
  return [
    problem(
      'VERBO-S002',
      file.path,
      `O nome do arquivo repete a pasta "${file.folder.wildcard ?? ''}".`,
      'Tire o nome da pasta do nome do arquivo (a pasta já diz).',
    ),
  ];
}

/** VERBO-S001 (tudo numa pasta declarada) e VERBO-S002 (nomes em kebab-case, com o sufixo do papel). */
export function layoutProblems(project: AppProject): Problem[] {
  return [
    ...missingEntries(project),
    ...unusedDeclarations(project),
    ...project.files.flatMap((file) => [
      ...misplaced(file),
      ...wrongKind(file),
      ...kebabFolders(file),
      ...fileName(file),
    ]),
  ];
}
