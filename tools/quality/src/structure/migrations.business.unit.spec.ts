import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { migrationProblems } from './migrations.js';
import { loadApp, type AppProject } from './project.js';

const SCHEMA = 'src/shared/schemas/notes.schema.ts';
const REPOSITORY = 'src/server/modules/notes/repositories/notes.repository.ts';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/server/index.ts': 'A montagem do servidor.' },
    folders: {
      'shared/schemas': { role: 'schema', description: 'Os schemas.' },
      'server/modules/*/repositories': { role: 'repository', description: 'Os arquivos.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-migrations-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const REGISTER_HINT =
  'Registre o arquivo no mesmo schema: `export const xStored = storedFile(xSchema, <versão>, { <versão de antes>: (dados) => … })`. A leitura migra pela versão gravada e ignora o campo que não conhece; a escrita segue estrita.';
const READ_HINT =
  'Leia pelo arquivo registrado (`xStored.safeParse` ou `xStored.load`): ele migra da versão gravada até a atual e não invalida o arquivo por um campo de uma versão mais nova.';

function S025(location: string, message: string, hint: string) {
  return { code: 'VERBO-S025', location, message, hint };
}

/** Um schema versionado e, depois dele, o que o registra. */
function schema(version: number, registration: string): string {
  return [
    "import { z } from 'zod';",
    "import { storedFile } from '../kernel/stored';",
    `export const notesSchema = z.strictObject({ version: z.literal(${String(version)}), title: z.string() });`,
    registration,
    '',
  ].join('\n');
}

describe('migrationProblems', () => {
  test('[MIGRAT-BUS-U01] a versioned schema with its storedFile and the whole ladder passes', () => {
    const project = app({
      [SCHEMA]: schema(
        3,
        'export const notesStored = storedFile(notesSchema, 3, { 1: (d) => d, 2: (d) => d });',
      ),
      [REPOSITORY]: 'notesStored.safeParse({});\nother.safeParse({});\n',
    });
    expect(migrationProblems(project)).toStrictEqual([]);
  });

  test('[MIGRAT-BUS-U02] a versioned schema without storedFile is reported at its version', () => {
    const project = app({ [SCHEMA]: schema(1, '') });
    expect(migrationProblems(project)).toStrictEqual([
      S025(
        `${SCHEMA}:3`,
        'notesSchema é um arquivo salvo com versão, sem storedFile registrado.',
        REGISTER_HINT,
      ),
    ]);
  });

  test('[MIGRAT-BUS-U03] another version, a missing step or a step from the future is reported at the registration', () => {
    const other = app({
      [SCHEMA]: schema(2, 'export const notesStored = storedFile(notesSchema, 1, {});'),
    });
    const gap = app({
      [SCHEMA]: schema(
        3,
        'export const notesStored = storedFile(notesSchema, 3, { 1: (d) => d });',
      ),
    });
    const future = app({
      [SCHEMA]: schema(
        1,
        'export const notesStored = storedFile(notesSchema, 1, { 1: (d) => d });',
      ),
    });
    expect(migrationProblems(other)).toStrictEqual([
      S025(
        `${SCHEMA}:4`,
        'storedFile(notesSchema) registra a versão 1, mas o schema é da 2.',
        REGISTER_HINT,
      ),
    ]);
    expect(migrationProblems(gap)).toStrictEqual([
      S025(
        `${SCHEMA}:4`,
        'storedFile(notesSchema): falta a migração da versão 2 para a seguinte.',
        REGISTER_HINT,
      ),
    ]);
    expect(migrationProblems(future)).toStrictEqual([
      S025(
        `${SCHEMA}:4`,
        'storedFile(notesSchema): uma migração vem de uma versão que não é anterior à 1.',
        REGISTER_HINT,
      ),
    ]);
  });

  test('[MIGRAT-BUS-U04] outside the schemas, a versioned schema is read through its registration, never directly', () => {
    const project = app({
      [SCHEMA]: schema(1, 'export const notesStored = storedFile(notesSchema, 1, {});'),
      [REPOSITORY]:
        'const a = notesSchema.safeParse({});\nconst b = notesSchema.parse({});\nconst c = notesSchema.shape;\n',
    });
    expect(migrationProblems(project)).toStrictEqual([
      S025(
        `${REPOSITORY}:1`,
        'notesSchema.safeParse lê um arquivo salvo sem a migração.',
        READ_HINT,
      ),
      S025(`${REPOSITORY}:2`, 'notesSchema.parse lê um arquivo salvo sem a migração.', READ_HINT),
    ]);
  });
});
