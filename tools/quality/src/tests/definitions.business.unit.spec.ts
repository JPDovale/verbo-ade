import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  CATEGORIES,
  readDefinitions,
  syncDefinitions,
  validateDefinitions,
  writeDefinitions,
  type Definition,
  type Definitions,
} from './definitions.js';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-definitions-'));
  dirs.push(dir);
  return dir;
}

function definition(code: string, validation = false, contract = false): Definition {
  return { code, categories: { business: true, validation, contract }, level: 'unit' };
}

const HINT = 'Corrija .quality/tests/definitions.json (ou rode `pnpm test sync`).';
const LOCATION = 'pkg/.quality/tests/definitions.json';

describe('readDefinitions and writeDefinitions', () => {
  test('[DEFINI-BUS-U01] the categories are business, validation, contract and browser', () => {
    expect(CATEGORIES).toStrictEqual(['business', 'validation', 'contract', 'browser']);
  });

  test('[DEFINI-BUS-U02] a package without definitions has none', () => {
    expect(readDefinitions(tempRoot())).toStrictEqual({ version: 1, targets: {} });
  });

  test('[DEFINI-BUS-U03] the definitions are written sorted by file and read back', () => {
    const root = tempRoot();
    const definitions: Definitions = {
      version: 1,
      targets: {
        'src/b.ts': { ...definition('BB'), level: 'e2e' },
        'src/a.ts': definition('AA', true, true),
      },
    };
    writeDefinitions(root, definitions);
    const file = join(root, '.quality/tests/definitions.json');
    const content = {
      version: 1,
      targets: {
        'src/a.ts': definition('AA', true, true),
        'src/b.ts': { ...definition('BB'), level: 'e2e' },
      },
    };
    expect(readFileSync(file, 'utf8')).toBe(`${JSON.stringify(content, null, 2)}\n`);
    expect(Object.keys(readDefinitions(root).targets)).toStrictEqual(['src/a.ts', 'src/b.ts']);
    expect(readDefinitions(root)).toStrictEqual(content);
  });

  test('[DEFINI-BUS-U04] definitions outside the schema are refused', () => {
    const root = tempRoot();
    mkdirSync(join(root, '.quality/tests'), { recursive: true });
    writeFileSync(
      join(root, '.quality/tests/definitions.json'),
      JSON.stringify({ version: 2, targets: {} }),
    );
    expect(() => readDefinitions(root)).toThrow('Invalid input: expected 1');
  });

  test('[DEFINI-BUS-U14] the browser category is optional, and kept when written', () => {
    const root = tempRoot();
    const browser: Definition = {
      code: 'VV',
      categories: { business: true, validation: false, contract: false, browser: true },
      level: 'unit',
    };
    const definitions: Definitions = {
      version: 1,
      targets: { 'src/a.ts': definition('AA'), 'src/v.tsx': browser },
    };
    writeDefinitions(root, definitions);
    expect(readDefinitions(root)).toStrictEqual(definitions);
    expect(readDefinitions(root).targets['src/a.ts']?.categories.browser).toBe(undefined);
  });
});

describe('validateDefinitions', () => {
  test('[DEFINI-BUS-U05] definitions matching the targets have no problems', () => {
    const definitions: Definitions = {
      version: 1,
      targets: { 'src/a.ts': definition('A1'), 'src/h.ts': definition('HANDLR', true, true) },
    };
    const targets = [
      { file: 'src/a.ts', handler: false },
      { file: 'src/h.ts', handler: true },
    ];
    expect(validateDefinitions('pkg/', targets, definitions)).toStrictEqual([]);
  });

  test('[DEFINI-BUS-U15] the browser category is never required, on or off', () => {
    const on: Definition = {
      code: 'H1',
      categories: { business: true, validation: true, contract: true, browser: true },
      level: 'unit',
    };
    const definitions: Definitions = {
      version: 1,
      targets: {
        'src/h.ts': on,
        'src/v.tsx': {
          ...definition('V1'),
          categories: { ...definition('V1').categories, browser: false },
        },
        'src/w.tsx': { ...on, code: 'W1' },
      },
    };
    const targets = [
      { file: 'src/h.ts', handler: true },
      { file: 'src/v.tsx', handler: false },
      { file: 'src/w.tsx', handler: false },
    ];
    expect(validateDefinitions('pkg/', targets, definitions)).toStrictEqual([]);
  });

  test('[DEFINI-BUS-U06] a target without definition and a definition without target are a T001', () => {
    const definitions: Definitions = { version: 1, targets: { 'src/velho.ts': definition('VE') } };
    expect(
      validateDefinitions('pkg/', [{ file: 'src/novo.ts', handler: false }], definitions),
    ).toStrictEqual([
      {
        code: 'VERBO-T001',
        location: 'pkg/src/novo.ts',
        message: 'O arquivo não tem definição de teste.',
        hint: 'Rode `pnpm test sync` e escreva as specs.',
      },
      {
        code: 'VERBO-T001',
        location: LOCATION,
        message: 'src/velho.ts está nas definições, mas não é (mais) um alvo de teste.',
        hint: 'Rode `pnpm test sync`.',
      },
    ]);
  });

  test('[DEFINI-BUS-U07] a code that is not 2 to 6 capitals or digits is a T001', () => {
    const codes = ['A', 'ABCDEFG', 'ab', 'A-B', 'XAB-', '-ABX'];
    const definitions: Definitions = {
      version: 1,
      targets: Object.fromEntries(codes.map((code) => [`src/${code}.ts`, definition(code)])),
    };
    const targets = codes.map((code) => ({ file: `src/${code}.ts`, handler: false }));
    expect(validateDefinitions('pkg/', targets, definitions)).toStrictEqual(
      codes.map((code) => ({
        code: 'VERBO-T001',
        location: LOCATION,
        message: `Código "${code}" inválido (2 a 6 letras maiúsculas ou dígitos).`,
        hint: HINT,
      })),
    );
  });

  test('[DEFINI-BUS-U08] a code shared by two targets is a T001 for the second one', () => {
    const definitions: Definitions = {
      version: 1,
      targets: {
        'src/a.ts': definition('AA'),
        'src/b.ts': definition('AA'),
        'src/c.ts': definition('AA'),
      },
    };
    const targets = ['src/a.ts', 'src/b.ts', 'src/c.ts'].map((file) => ({ file, handler: false }));
    expect(validateDefinitions('', targets, definitions)).toStrictEqual([
      {
        code: 'VERBO-T001',
        location: '.quality/tests/definitions.json',
        message: 'O código "AA" também é de src/a.ts.',
        hint: HINT,
      },
      {
        code: 'VERBO-T001',
        location: '.quality/tests/definitions.json',
        message: 'O código "AA" também é de src/a.ts.',
        hint: HINT,
      },
    ]);
  });

  test('[DEFINI-BUS-U09] a required category turned off is a T001', () => {
    const off: Definition = {
      code: 'HH',
      categories: { business: false, validation: false, contract: true },
      level: 'unit',
    };
    const definitions: Definitions = {
      version: 1,
      targets: { 'src/h.ts': off, 'src/s.ts': { ...off, code: 'SS' } },
    };
    const targets = [
      { file: 'src/h.ts', handler: true },
      { file: 'src/s.ts', handler: false },
    ];
    expect(validateDefinitions('pkg/', targets, definitions)).toStrictEqual([
      {
        code: 'VERBO-T001',
        location: LOCATION,
        message: 'A categoria business é obrigatória para src/h.ts e não pode ser desligada.',
        hint: HINT,
      },
      {
        code: 'VERBO-T001',
        location: LOCATION,
        message: 'A categoria validation é obrigatória para src/h.ts e não pode ser desligada.',
        hint: HINT,
      },
      {
        code: 'VERBO-T001',
        location: LOCATION,
        message: 'A categoria business é obrigatória para src/s.ts e não pode ser desligada.',
        hint: HINT,
      },
    ]);
  });
});

describe('syncDefinitions', () => {
  test('[DEFINI-BUS-U10] new targets get a code from the file name and the required categories', () => {
    const synced = syncDefinitions(
      [
        { file: 'src/x/use-thing.hook.ts', handler: false },
        { file: 'src/x/save.handler.ts', handler: true },
        { file: 'src/a.ts', handler: false },
        { file: 'src/Big9.ts', handler: false },
        { file: 'src/x/dispatcher.ts', handler: false },
      ],
      { version: 1, targets: {} },
    );
    expect(synced).toStrictEqual({
      definitions: {
        version: 1,
        targets: {
          'src/x/use-thing.hook.ts': definition('USETHI'),
          'src/x/save.handler.ts': definition('SAVE', true, true),
          'src/a.ts': definition('AX'),
          'src/Big9.ts': definition('IG9'),
          'src/x/dispatcher.ts': definition('DISPAT'),
        },
      },
      added: [
        'src/x/use-thing.hook.ts',
        'src/x/save.handler.ts',
        'src/a.ts',
        'src/Big9.ts',
        'src/x/dispatcher.ts',
      ],
      removed: [],
    });
  });

  test('[DEFINI-BUS-U11] existing definitions are kept and stale ones removed', () => {
    const current: Definitions = {
      version: 1,
      targets: { 'src/a.ts': definition('KEEP', true), 'src/old.ts': definition('OLD') },
    };
    expect(syncDefinitions([{ file: 'src/a.ts', handler: true }], current)).toStrictEqual({
      definitions: { version: 1, targets: { 'src/a.ts': definition('KEEP', true) } },
      added: [],
      removed: ['src/old.ts'],
    });
  });

  test('[DEFINI-BUS-U12] a taken code gets the first free number on its first four letters', () => {
    const current: Definitions = {
      version: 1,
      targets: {
        'src/a.ts': definition('DISPAT'),
        'src/b.ts': definition('DISP0'),
        'src/old.ts': definition('DISP1'),
      },
    };
    const synced = syncDefinitions(
      [
        { file: 'src/a.ts', handler: false },
        { file: 'src/b.ts', handler: false },
        { file: 'src/x/dispatch.ts', handler: false },
        { file: 'src/y/dispatch.ts', handler: false },
      ],
      current,
    );
    expect(synced.definitions.targets).toStrictEqual({
      'src/a.ts': definition('DISPAT'),
      'src/b.ts': definition('DISP0'),
      'src/x/dispatch.ts': definition('DISP1'),
      'src/y/dispatch.ts': definition('DISP2'),
    });
  });

  test('[DEFINI-BUS-U13] without a free code the sync fails', () => {
    const taken = ['AX', ...Array.from({ length: 100 }, (_, index) => `AX${index}`)];
    const current: Definitions = {
      version: 1,
      targets: Object.fromEntries(taken.map((code) => [`src/${code}.ts`, definition(code)])),
    };
    const targets = [
      ...taken.map((code) => ({ file: `src/${code}.ts`, handler: false })),
      { file: 'src/a.ts', handler: false },
    ];
    expect(() => syncDefinitions(targets, current)).toThrow('Sem código livre para src/a.ts.');
  });
});
