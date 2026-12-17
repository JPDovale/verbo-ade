import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Problem } from '../shared/problem.js';
import { readSource, type SourceFile } from '../shared/source.js';
import type { Category, Definition, Definitions } from './definitions.js';
import { missingSpecs, nameSpec, specProblems, type NamedSpec } from './specs.js';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sourceAt(file: string, code: string): SourceFile {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-specs-'));
  dirs.push(dir);
  mkdirSync(join(dir, dirname(file)), { recursive: true });
  writeFileSync(join(dir, file), code);
  return readSource(dir, file);
}

const BUSINESS: Definition = {
  code: 'AB',
  categories: { business: true, validation: false, contract: false },
  level: 'unit',
};
const HANDLER: Definition = {
  code: 'HD',
  categories: { business: true, validation: true, contract: true },
  level: 'e2e',
};
const definitions: Definitions = {
  version: 1,
  targets: { 'src/a.ts': BUSINESS, 'src/h.tsx': HANDLER },
};
const targets = [
  { file: 'src/a.ts', handler: false },
  { file: 'src/h.tsx', handler: true },
  { file: 'src/sem.ts', handler: false },
];

const SPEC = 'src/a.business.unit.spec.ts';
const NAMED: NamedSpec = {
  file: SPEC,
  target: 'src/a.ts',
  category: 'business',
  definition: BUSINESS,
};
const FILES = new Set(['src/a.ts', SPEC]);
const HEADER = "import { expect, test } from 'vitest';\nimport { a } from './a.js';\n";
const LOCATION = `pkg/${SPEC}`;

function handlerSpec(category: Category): NamedSpec {
  return {
    file: `src/h.${category}.e2e.spec.tsx`,
    target: 'src/h.tsx',
    category,
    definition: HANDLER,
  };
}

function problemsOf(body: string): Problem[] {
  return specProblems('pkg/', sourceAt(SPEC, `${HEADER}${body}`), NAMED, FILES);
}

/** `local mensagem` de cada problema: o bastante para as listas longas. */
function briefOf(body: string): string[] {
  return problemsOf(body).map((item) => `${item.code} ${item.location} ${item.message}`);
}

/** Um caso válido em volta de `lines`, a partir da linha 4. */
function inCase(lines: readonly string[]): string {
  return ["test('[AB-BUS-U01] caso', () => {", ...lines, '  expect(a).toBe(b);', '});'].join('\n');
}

function notTarget(file: string): Problem {
  return {
    code: 'VERBO-T003',
    location: `pkg/${file}`,
    message: 'A spec não é de nenhum alvo de teste.',
    hint: 'Specs se chamam <alvo>.<business|validation|contract|browser>.<unit|e2e>.spec.ts, ao lado do alvo.',
  };
}

describe('missingSpecs', () => {
  test('[SPECS-BUS-U01] every enabled category without its spec is a T002', () => {
    expect(missingSpecs('pkg/', targets, definitions, [])).toStrictEqual([
      {
        code: 'VERBO-T002',
        location: 'pkg/src/a.business.unit.spec.ts',
        message: 'Falta a spec business de src/a.ts.',
        hint: 'Crie-a com os casos [AB-BUS-U01]…',
      },
      {
        code: 'VERBO-T002',
        location: 'pkg/src/h.business.e2e.spec.ts',
        message: 'Falta a spec business de src/h.tsx.',
        hint: 'Crie-a com os casos [HD-BUS-E01]…',
      },
      {
        code: 'VERBO-T002',
        location: 'pkg/src/h.validation.e2e.spec.ts',
        message: 'Falta a spec validation de src/h.tsx.',
        hint: 'Crie-a com os casos [HD-VAL-E01]…',
      },
      {
        code: 'VERBO-T002',
        location: 'pkg/src/h.contract.e2e.spec.ts',
        message: 'Falta a spec contract de src/h.tsx.',
        hint: 'Crie-a com os casos [HD-CTR-E01]…',
      },
    ]);
  });

  test('[SPECS-BUS-U02] a spec in .ts or .tsx, of the right level, counts as present', () => {
    const specs = [
      'src/a.business.unit.spec.tsx',
      'src/h.business.e2e.spec.ts',
      'src/h.validation.e2e.spec.tsx',
      'src/h.contract.unit.spec.ts',
    ];
    expect(
      missingSpecs('', targets, definitions, specs).map((item) => item.location),
    ).toStrictEqual(['src/h.contract.e2e.spec.ts']);
  });

  test('[SPECS-BUS-U03] a disabled category needs no spec', () => {
    const only: Definitions = { version: 1, targets: { 'src/a.ts': BUSINESS } };
    expect(missingSpecs('', targets, only, ['src/a.business.unit.spec.ts'])).toStrictEqual([]);
  });
});

describe('nameSpec', () => {
  test('[SPECS-BUS-U04] a spec of an enabled category and level is named after its target', () => {
    expect(nameSpec('pkg/', SPEC, targets, definitions)).toStrictEqual(NAMED);
    expect(nameSpec('pkg/', 'src/h.contract.e2e.spec.tsx', targets, definitions)).toStrictEqual(
      handlerSpec('contract'),
    );
  });

  test('[SPECS-BUS-U05] a file that is not the spec of a defined target is a T003', () => {
    const files = [
      'src/a.spec.ts',
      'src/a.business.unit.spec.ts.bak',
      'src/a.business.unit.spec.js',
      'src/a.other.unit.spec.ts',
      'src/a.business.int.spec.ts',
      'src/b.business.unit.spec.ts',
      'src/sem.business.unit.spec.ts',
      'x/src/a.business.unit.spec.ts',
    ];
    expect(files.map((file) => nameSpec('pkg/', file, targets, definitions))).toStrictEqual(
      files.map(notTarget),
    );
  });

  test('[SPECS-BUS-U06] a disabled category or another level is a T003', () => {
    const hint = 'Ligue-a em .quality/tests/definitions.json, ou apague a spec.';
    expect(nameSpec('pkg/', 'src/a.validation.unit.spec.ts', targets, definitions)).toStrictEqual({
      code: 'VERBO-T003',
      location: 'pkg/src/a.validation.unit.spec.ts',
      message: 'A categoria validation (unit) não está ligada para src/a.ts.',
      hint,
    });
    expect(nameSpec('', 'src/a.business.e2e.spec.ts', targets, definitions)).toStrictEqual({
      code: 'VERBO-T003',
      location: 'src/a.business.e2e.spec.ts',
      message: 'A categoria business (e2e) não está ligada para src/a.ts.',
      hint,
    });
  });
});

describe('specProblems', () => {
  test('[SPECS-BUS-U07] a clean spec has no problems', () => {
    expect(
      problemsOf(inCase(['  const c = [a] as const;', '  expect(new Date(0)).toBe(c);'])),
    ).toStrictEqual([]);
  });

  test('[SPECS-BUS-U08] conditional logic of any kind is a T004 on its line', () => {
    const body = inCase([
      '  if (a) b();',
      '  for (;;) b();',
      '  for (const k in a) b(k);',
      '  for (const k of a) b(k);',
      '  while (a) b();',
      '  do b(); while (a);',
      '  switch (a) { default: b(); }',
      '  const c = a ? b : d;',
      '  try { b(c); } catch { b(); }',
    ]);
    expect(problemsOf(body)[0]).toStrictEqual({
      code: 'VERBO-T004',
      location: `${LOCATION}:4`,
      message: 'Proibido numa spec: lógica condicional (if, laço, switch, ternário, try).',
      hint: 'Uma spec é uma lista de fatos: um caso por situação, sem lógica.',
    });
    expect(problemsOf(body).map((item) => item.location)).toStrictEqual(
      [4, 5, 6, 7, 8, 9, 10, 11, 12].map((line) => `${LOCATION}:${line}`),
    );
  });

  test('[SPECS-BUS-U09] skip, only, todo, skipIf and runIf are a T005; each is not', () => {
    const body = [
      inCase([]),
      "test.skip('[AB-BUS-U02] a', () => {});",
      "it.only('[AB-BUS-U03] b', () => {});",
      "describe.todo('c');",
      "test.skipIf(a)('[AB-BUS-U04] d', () => {});",
      "test.runIf(a)('[AB-BUS-U05] e', () => {});",
      'test.each(a);',
    ].join('\n');
    expect(problemsOf(body)[0]).toStrictEqual({
      code: 'VERBO-T005',
      location: `${LOCATION}:6`,
      message: 'Proibido numa spec: .skip.',
      hint: 'Todo caso roda sempre: apague o modificador.',
    });
    expect(briefOf(body)).toStrictEqual([
      `VERBO-T005 ${LOCATION}:6 Proibido numa spec: .skip.`,
      `VERBO-T005 ${LOCATION}:7 Proibido numa spec: .only.`,
      `VERBO-T005 ${LOCATION}:8 Proibido numa spec: .todo.`,
      `VERBO-T005 ${LOCATION}:9 Proibido numa spec: .skipIf.`,
      `VERBO-T005 ${LOCATION}:10 Proibido numa spec: .runIf.`,
    ]);
  });

  test('[SPECS-BUS-U10] every weak matcher is a T006, computed or exact ones are not', () => {
    const matchers = [
      'toBeTruthy',
      'toBeFalsy',
      'toBeDefined',
      'toEqual',
      'toMatchObject',
      'toContain',
      'toContainEqual',
      'toHaveProperty',
      'toMatch',
      'toMatchSnapshot',
      'toMatchInlineSnapshot',
      'toThrowErrorMatchingSnapshot',
      'toThrowErrorMatchingInlineSnapshot',
      'toMatchFileSnapshot',
      'toHaveBeenCalled',
    ];
    const body = inCase([
      ...matchers.map((name) => `  expect(a).${name}(b);`),
      "  expect(a)['toEqual'](b);",
      '  expect(a).toStrictEqual(b);',
      '  expect(a)[toEqual](b);',
    ]);
    expect(problemsOf(body)[0]).toStrictEqual({
      code: 'VERBO-T006',
      location: `${LOCATION}:4`,
      message: 'Proibido numa spec: .toBeTruthy().',
      hint: 'Afirme o valor inteiro e exato: toStrictEqual, toBe, toThrow(<mensagem>).',
    });
    expect(briefOf(body)).toStrictEqual(
      matchers.map(
        (name, index) => `VERBO-T006 ${LOCATION}:${index + 4} Proibido numa spec: .${name}().`,
      ),
    );
  });

  test('[SPECS-BUS-U11] the loose expect helpers are a T006, the others are not', () => {
    const helpers = [
      'anything',
      'any',
      'objectContaining',
      'arrayContaining',
      'stringContaining',
      'stringMatching',
    ];
    const body = inCase([
      ...helpers.map((name) => `  expect(a).toBe(expect.${name}(b));`),
      '  expect.assertions(b);',
      '  other.any(b);',
    ]);
    expect(briefOf(body)).toStrictEqual(
      helpers.map(
        (name, index) =>
          `VERBO-T006 ${LOCATION}:${index + 4} Proibido numa spec: expect.${name}().`,
      ),
    );
  });

  test('[SPECS-BUS-U12] a constant expect and a toThrow without message are a T006', () => {
    const body = inCase([
      '  expect(1).toBe(a);',
      "  expect('x').toBe(a);",
      '  expect(f).toThrow();',
      "  expect(f).toThrow('mensagem');",
      '  expect().toBe(a);',
      '  other(1);',
      '  toThrow();',
      '  new expect(1);',
      '  new f.toThrow();',
    ]);
    expect(briefOf(body)).toStrictEqual([
      `VERBO-T006 ${LOCATION}:4 Proibido numa spec: expect(<constante>).`,
      `VERBO-T006 ${LOCATION}:5 Proibido numa spec: expect(<constante>).`,
      `VERBO-T006 ${LOCATION}:6 Proibido numa spec: .toThrow() sem a mensagem.`,
    ]);
  });

  test('[SPECS-BUS-U13] module mocks through vi are a T007, vi.fn is not', () => {
    const mocks = ['mock', 'doMock', 'hoisted', 'spyOn', 'stubGlobal', 'stubEnv', 'unmock'];
    const body = inCase([
      ...mocks.map((name) => `  vi.${name}(b);`),
      '  vi.fn(b);',
      '  other.mock(b);',
    ]);
    expect(problemsOf(body)[0]).toStrictEqual({
      code: 'VERBO-T007',
      location: `${LOCATION}:4`,
      message: 'Proibido numa spec: vi.mock.',
      hint: 'Sem mocks de módulo: use o dublê do provider (providers/<n>/mocks) ou passe a dependência.',
    });
    expect(briefOf(body)).toStrictEqual(
      mocks.map(
        (name, index) => `VERBO-T007 ${LOCATION}:${index + 4} Proibido numa spec: vi.${name}.`,
      ),
    );
  });

  test('[SPECS-BUS-U14] real time and randomness are a T008', () => {
    const body = inCase([
      '  b(Date.now());',
      '  b(Math.random());',
      '  b(performance.now());',
      '  b(new Date());',
      '  setTimeout(b);',
      '  setInterval(b);',
      '  b(new Date(0), Date.parse(c), new Other(), Math.max(c), Date());',
      '  class C { #setTimeout = 1; }',
    ]);
    expect(problemsOf(body)[0]).toStrictEqual({
      code: 'VERBO-T008',
      location: `${LOCATION}:4`,
      message: 'Proibido numa spec: Date.now.',
      hint: 'Sem tempo real nem aleatoriedade: injete um Clock/IdGenerator fixo.',
    });
    expect(briefOf(body)).toStrictEqual([
      `VERBO-T008 ${LOCATION}:4 Proibido numa spec: Date.now.`,
      `VERBO-T008 ${LOCATION}:5 Proibido numa spec: Math.random.`,
      `VERBO-T008 ${LOCATION}:6 Proibido numa spec: performance.now.`,
      `VERBO-T008 ${LOCATION}:7 Proibido numa spec: new Date().`,
      `VERBO-T008 ${LOCATION}:8 Proibido numa spec: setTimeout.`,
      `VERBO-T008 ${LOCATION}:9 Proibido numa spec: setInterval.`,
    ]);
  });

  test('[SPECS-BUS-U15] as, angle-bracket and non-null casts are a T009, as const is not', () => {
    const body = inCase([
      '  const c = a as Foo;',
      '  const d = <Foo>a;',
      '  const e = a!;',
      '  const f = [c, d, e] as const;',
      '  b(f);',
    ]);
    expect(problemsOf(body)[0]).toStrictEqual({
      code: 'VERBO-T009',
      location: `${LOCATION}:4`,
      message: 'Proibido numa spec: cast de tipo.',
      hint: 'Monte o valor com o tipo certo, sem cast.',
    });
    expect(problemsOf(body).map((item) => item.location)).toStrictEqual(
      [4, 5, 6].map((line) => `${LOCATION}:${line}`),
    );
  });

  test('[SPECS-BUS-U16] a spec that imports neither its target nor vitest is a T010 and a T011', () => {
    const source = sourceAt(
      SPEC,
      ["import { b } from './b.js';", "import 'vitest/config';", inCase([])].join('\n'),
    );
    const files = new Set(['src/a.ts', 'src/b.ts', SPEC]);
    expect(specProblems('pkg/', source, NAMED, files)).toStrictEqual([
      {
        code: 'VERBO-T010',
        location: LOCATION,
        message: 'A spec não importa o arquivo que testa (src/a.ts).',
        hint: "Importe-o: import { … } from './a';",
      },
      {
        code: 'VERBO-T011',
        location: LOCATION,
        message: 'A spec não importa describe/test/expect de vitest.',
        hint: "import { describe, expect, test } from 'vitest';",
      },
    ]);
  });

  test('[SPECS-BUS-U17] the target import may omit the extension and the hint drops .tsx', () => {
    const named = handlerSpec('business');
    const valid =
      "import { test } from 'vitest';\nimport { h } from './h';\ntest('[HD-BUS-E01] x', () => { expect(h).toBe(b); });";
    const files = new Set(['src/h.tsx', named.file]);
    expect(specProblems('', sourceAt(named.file, valid), named, files)).toStrictEqual([]);
    expect(
      specProblems('', sourceAt(named.file, valid.replace("'./h'", "'./g'")), named, files),
    ).toStrictEqual([
      {
        code: 'VERBO-T010',
        location: 'src/h.business.e2e.spec.tsx',
        message: 'A spec não importa o arquivo que testa (src/h.tsx).',
        hint: "Importe-o: import { … } from './h';",
      },
    ]);
  });

  test('[SPECS-BUS-U18] a case without the ID of its target, category and level is a T012', () => {
    const body = [
      inCase([]),
      "test('sem id', () => { expect(a).toBe(b); });",
      "test('[XY-BUS-U02] outro alvo', () => { expect(a).toBe(b); });",
      "test('[AB-VAL-U03] outra categoria', () => { expect(a).toBe(b); });",
      "test('[AB-BUS-E04] outro nível', () => { expect(a).toBe(b); });",
    ].join('\n');
    expect(problemsOf(body)).toStrictEqual(
      [
        [6, 'sem id'],
        [7, '[XY-BUS-U02] outro alvo'],
        [8, '[AB-VAL-U03] outra categoria'],
        [9, '[AB-BUS-E04] outro nível'],
      ].map(([line, title]) => ({
        code: 'VERBO-T012',
        location: `${LOCATION}:${line}`,
        message: `O caso "${title}" não começa com o ID [AB-BUS-UNN].`,
        hint: 'Comece o título com [AB-BUS-U01], [AB-BUS-U02]…',
      })),
    );
  });

  test('[SPECS-BUS-U19] a repeated ID is a T012 on the repetition', () => {
    const body = [
      inCase([]),
      "test('[AB-BUS-U01] de novo', () => { expect(a).toBe(b); });",
      "test('sem id 1', () => { expect(a).toBe(b); });",
      "test('sem id 2', () => { expect(a).toBe(b); });",
    ].join('\n');
    expect(problemsOf(body)).toStrictEqual([
      {
        code: 'VERBO-T012',
        location: `${LOCATION}:6`,
        message: 'O ID AB-BUS-U01 se repete na spec.',
        hint: 'Cada caso tem o seu ID.',
      },
      {
        code: 'VERBO-T012',
        location: `${LOCATION}:7`,
        message: 'O caso "sem id 1" não começa com o ID [AB-BUS-UNN].',
        hint: 'Comece o título com [AB-BUS-U01], [AB-BUS-U02]…',
      },
      {
        code: 'VERBO-T012',
        location: `${LOCATION}:8`,
        message: 'O caso "sem id 2" não começa com o ID [AB-BUS-UNN].',
        hint: 'Comece o título com [AB-BUS-U01], [AB-BUS-U02]…',
      },
    ]);
  });

  test('[SPECS-BUS-U20] a case without expect is a T013', () => {
    const body = [inCase([]), "test('[AB-BUS-U02] vazio', () => { b(); });"].join('\n');
    expect(problemsOf(body)).toStrictEqual([
      {
        code: 'VERBO-T013',
        location: `${LOCATION}:6`,
        message: 'O caso "[AB-BUS-U02] vazio" não afirma nada.',
        hint: 'Todo caso tem pelo menos um expect.',
      },
    ]);
  });

  test('[SPECS-BUS-U21] a spec without cases is a T013', () => {
    expect(problemsOf('b();')).toStrictEqual([
      {
        code: 'VERBO-T013',
        location: LOCATION,
        message: 'A spec não tem casos.',
        hint: 'Escreva os casos com test(…).',
      },
    ]);
  });

  test('[SPECS-BUS-U22] the case prefix follows the category and level codes', () => {
    const named = handlerSpec('contract');
    const code = [
      "import { test } from 'vitest';",
      "import { h } from './h.js';",
      "test('[HD-CTR-E01] x', () => { expect(h).toBe(b); });",
      "test('[HD-VAL-E02] y', () => { expect(h).toBe(b); });",
    ].join('\n');
    const files = new Set(['src/h.tsx', named.file]);
    expect(specProblems('', sourceAt(named.file, code), named, files)).toStrictEqual([
      {
        code: 'VERBO-T012',
        location: 'src/h.contract.e2e.spec.tsx:4',
        message: 'O caso "[HD-VAL-E02] y" não começa com o ID [HD-CTR-ENN].',
        hint: 'Comece o título com [HD-CTR-E01], [HD-CTR-E02]…',
      },
    ]);
  });

  test('[SPECS-BUS-U23] only the final .ts of a target is its extension', () => {
    const odd: Definitions = {
      version: 1,
      targets: { 'src/v.tsv.ts': { ...BUSINESS, code: 'TV' } },
    };
    const oddTargets = [{ file: 'src/v.tsv.ts', handler: false }];
    const file = 'src/v.tsv.business.unit.spec.ts';
    expect(missingSpecs('', oddTargets, odd, []).map((item) => item.location)).toStrictEqual([
      file,
    ]);
    const named: NamedSpec = {
      file,
      target: 'src/v.tsv.ts',
      category: 'business',
      definition: { ...BUSINESS, code: 'TV' },
    };
    expect(nameSpec('', file, oddTargets, odd)).toStrictEqual(named);
    const code =
      "import { test } from 'vitest';\ntest('[TV-BUS-U01] x', () => { expect(a).toBe(b); });";
    expect(
      specProblems('', sourceAt(file, code), named, new Set(['src/v.tsv.ts', file])).map(
        (item) => item.hint,
      ),
    ).toStrictEqual(["Importe-o: import { … } from './v.tsv';"]);
  });
});

describe('the browser category', () => {
  const VIEW: Definition = {
    code: 'VW',
    categories: { business: true, validation: false, contract: false, browser: true },
    level: 'unit',
  };
  const withView: Definitions = {
    version: 1,
    targets: { 'src/a.ts': BUSINESS, 'src/v.view.tsx': VIEW },
  };
  const viewTargets = [...targets, { file: 'src/v.view.tsx', handler: false }];
  const file = 'src/v.view.browser.unit.spec.tsx';
  const named: NamedSpec = {
    file,
    target: 'src/v.view.tsx',
    category: 'browser',
    definition: VIEW,
  };

  test('[SPECS-BUS-U24] a browser spec is missing only where the category is on, with BRW cases', () => {
    expect(
      missingSpecs('', viewTargets, withView, [SPEC, 'src/v.view.business.unit.spec.tsx']),
    ).toStrictEqual([
      {
        code: 'VERBO-T002',
        location: 'src/v.view.browser.unit.spec.ts',
        message: 'Falta a spec browser de src/v.view.tsx.',
        hint: 'Crie-a com os casos [VW-BRW-U01]…',
      },
    ]);
    expect(
      missingSpecs('', viewTargets, withView, [SPEC, 'src/v.view.business.unit.spec.tsx', file]),
    ).toStrictEqual([]);
  });

  test('[SPECS-BUS-U25] a browser spec is named after its target; without the category it is a T003', () => {
    expect(nameSpec('', file, viewTargets, withView)).toStrictEqual(named);
    expect(nameSpec('pkg/', 'src/a.browser.unit.spec.tsx', viewTargets, withView)).toStrictEqual({
      code: 'VERBO-T003',
      location: 'pkg/src/a.browser.unit.spec.tsx',
      message: 'A categoria browser (unit) não está ligada para src/a.ts.',
      hint: 'Ligue-a em .quality/tests/definitions.json, ou apague a spec.',
    });
  });

  test('[SPECS-BUS-U26] the cases of a browser spec start with the BRW code', () => {
    const code = [
      "import { test } from 'vitest';",
      "import { v } from './v.view';",
      "test('[VW-BRW-U01] x', () => { expect(v).toBe(b); });",
      "test('[VW-BUS-U02] y', () => { expect(v).toBe(b); });",
    ].join('\n');
    const files = new Set(['src/v.view.tsx', file]);
    expect(specProblems('', sourceAt(file, code), named, files)).toStrictEqual([
      {
        code: 'VERBO-T012',
        location: `${file}:4`,
        message: 'O caso "[VW-BUS-U02] y" não começa com o ID [VW-BRW-UNN].',
        hint: 'Comece o título com [VW-BRW-U01], [VW-BRW-U02]…',
      },
    ]);
  });
});
