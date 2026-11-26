import { posix } from 'node:path';
import { isCode, isSpec, listFiles } from '../shared/files.js';
import type { FolderDeclaration, Manifest } from '../shared/manifest.js';
import { ROLES, zoneOf, type Role, type Zone } from '../shared/roles.js';
import { readSource, type SourceFile } from '../shared/source.js';

/** Um arquivo de `src` do app e o que o manifesto diz dele. */
export interface AppFile {
  /** Relativo à raiz (`src/main/x.ts`). */
  readonly path: string;
  /** Relativo a `src` (`main/x.ts`). */
  readonly inner: string;
  readonly zone: Zone | undefined;
  readonly entry: boolean;
  readonly spec: boolean;
  readonly code: boolean;
  /** A pasta declarada que o abriga (undefined: nenhuma). */
  readonly folder?: FolderMatch;
}

export interface FolderMatch {
  readonly pattern: string;
  readonly role: Role;
  /** O que o `*` do padrão casou (`main/modules/*\/handlers` → o módulo). */
  readonly wildcard?: string;
}

export interface AppProject {
  readonly root: string;
  readonly manifest: Manifest;
  readonly files: readonly AppFile[];
  readonly byPath: ReadonlyMap<string, AppFile>;
  /** Os arquivos de código fora das specs, já lidos. */
  readonly sources: ReadonlyMap<string, SourceFile>;
}

/** O valor do `*` quando a pasta casa o padrão; null quando não casa. */
export function matchFolder(pattern: string, folder: string): string | undefined | null {
  const expected = pattern.split('/');
  const actual = folder.split('/');
  if (expected.length !== actual.length) return null;
  const mismatch = expected.some((part, index) => part !== '*' && part !== actual[index]);
  if (mismatch) return null;
  const star = expected.indexOf('*');
  return star === -1 ? undefined : actual[star];
}

function folderOf(
  folders: Readonly<Record<string, FolderDeclaration>>,
  folder: string,
): FolderMatch | undefined {
  for (const [pattern, declaration] of Object.entries(folders)) {
    const wildcard = matchFolder(pattern, folder);
    if (wildcard === null) continue;
    return wildcard === undefined
      ? { pattern, role: declaration.role }
      : { pattern, role: declaration.role, wildcard };
  }
  return undefined;
}

function classify(manifest: Manifest, path: string): AppFile {
  const inner = path.slice('src/'.length);
  const folder = folderOf(manifest.app.folders, posix.dirname(inner));
  const base = {
    path,
    inner,
    zone: zoneOf(inner),
    entry: path in manifest.app.entries,
    spec: isSpec(path),
    code: isCode(path),
  };
  return folder ? { ...base, folder } : base;
}

export function roleOf(file: AppFile | undefined): Role | undefined {
  return file?.folder?.role;
}

/** Arquivo de código que as regras de papel cobram: nem entrada, nem spec, numa pasta declarada. */
export function isRoleCode(file: AppFile): file is AppFile & { readonly folder: FolderMatch } {
  return file.code && !file.spec && !file.entry && file.folder !== undefined;
}

export function loadApp(root: string, manifest: Manifest): AppProject {
  const files = listFiles(root, 'src').map((path) => classify(manifest, path));
  const sources = new Map(
    files
      .filter((file) => file.code && !file.spec)
      .map((file) => [file.path, readSource(root, file.path)] as const),
  );
  return {
    root,
    manifest,
    files,
    byPath: new Map(files.map((file) => [file.path, file])),
    sources,
  };
}

/** O arquivo de cada fonte cobrado pelas regras de papel, com a regra do papel. */
export function roleSources(project: AppProject) {
  return project.files.filter(isRoleCode).flatMap((file) => {
    const source = project.sources.get(file.path);
    return source ? [{ file, source, rule: ROLES[file.folder.role] }] : [];
  });
}
