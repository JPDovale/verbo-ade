import { describe, expect, test } from 'vitest';
import type { Change } from './changes.js';
import { blocking, diffFindings, type Finding } from './policy.js';

/** Os padrões são montados por partes: escritos por extenso, a própria política acusaria esta spec. */
const joined = (...parts: readonly string[]): string => parts.join('');
const LINT_OFF = joined('lint-', 'disable');
const ESLINT_OFF = joined('es', LINT_OFF);
const OXLINT_OFF = joined('ox', LINT_OFF);
const TS_IGNORE = joined('@ts-', 'ignore');
const TS_EXPECT = joined('@ts-', 'expect-error');
const TS_NOCHECK = joined('@ts-', 'nocheck');
const PRETTIER_OFF = joined('prettier-', 'ignore');
const JSCPD_OFF = joined('jscpd:', 'ignore');
const CAST_ANY = joined('as ', 'any');
const CAST_UNKNOWN = joined('as ', 'unknown ', 'as');

const HATCH_HINT =
  'Corrija o problema em vez de escondê-lo. Se não tiver como, pare e pergunte a uma pessoa.';
const GUARD_HINT = 'Uma pessoa revisa e aprova (IMAGO_APPROVED=1 no commit).';

function code(path: string, lines: readonly string[]): Change {
  return {
    path,
    added: lines.map((text, index) => ({ line: index + 1, text })),
    before: undefined,
    after: lines.join('\n'),
  };
}

function file(path: string, before: string | undefined, after?: string): Change {
  return { path, added: [], before, after };
}

function fix(location: string, message: string, hint: string): Finding {
  return { code: 'diff-fix', location, message, hint, level: 'FIX' };
}

function human(location: string, message: string, hint: string): Finding {
  return { code: 'diff-human', location, message, hint, level: 'HUMAN' };
}

function hatch(location: string, label: string): Finding {
  return fix(location, `Linha nova com ${label}.`, HATCH_HINT);
}

function manifest(sections: Readonly<Record<string, Readonly<Record<string, string>>>>): string {
  return JSON.stringify(sections);
}

function range(name: string, version: string): Finding {
  return fix(
    'package.json',
    `"${name}": "${version}" não é uma versão exata.`,
    'Use a versão exata (x.y.z) ou workspace:*.',
  );
}

function newDependency(path: string, name: string): Finding {
  return human(
    path,
    `Dependência nova: ${name}.`,
    'Uma pessoa aprova cada dependência nova (IMAGO_APPROVED=1 no commit).',
  );
}

const DEFINITIONS = '.quality/tests/definitions.json';
const BASELINE = '.quality/tests/baseline.json';

function definitions(
  targets: Readonly<Record<string, { business: boolean; validation: boolean; contract: boolean }>>,
  levels: Readonly<Record<string, string>> = {},
): string {
  return JSON.stringify({
    version: 1,
    targets: Object.fromEntries(
      Object.entries(targets).map(([target, categories]) => [
        target,
        { code: 'X', categories, level: levels[target] ?? 'unit' },
      ]),
    ),
  });
}

const ALL = { business: true, validation: true, contract: true };
const NONE = { business: false, validation: false, contract: false };

function baseline(
  cases: Readonly<Record<string, number>>,
  mutation: Readonly<Record<string, number>>,
): string {
  return JSON.stringify({
    version: 1,
    cases: Object.fromEntries(
      Object.entries(cases).map(([id, assertions]) => [id, { spec: 'a.spec.ts', assertions }]),
    ),
    mutation: Object.fromEntries(
      Object.entries(mutation).map(([target, score]) => [
        target,
        { score, mutants: 10, survived: 0 },
      ]),
    ),
  });
}

function baselineLoss(loss: string): Finding {
  return human(
    BASELINE,
    `Perda na baseline: ${loss}.`,
    'Uma pessoa aprova a perda (IMAGO_APPROVED=1).',
  );
}

describe('diffFindings: escape hatches', () => {
  test('[POLICY-BUS-U01] each kind of suppression or erasing cast on a new line is a FIX', () => {
    const change = code('src/a.ts', [
      `// ${ESLINT_OFF}`,
      `// ${OXLINT_OFF} no-console`,
      `// ${TS_IGNORE}`,
      `// ${TS_EXPECT}`,
      `// ${TS_NOCHECK}`,
      `// ${PRETTIER_OFF}`,
      `// ${JSCPD_OFF}`,
      `const a = b ${CAST_ANY};`,
      `const c = d ${CAST_UNKNOWN} string;`,
    ]);
    expect(diffFindings([change])).toStrictEqual([
      hatch('src/a.ts:1', 'supressão de lint'),
      hatch('src/a.ts:2', 'supressão de lint'),
      hatch('src/a.ts:3', 'supressão do TypeScript'),
      hatch('src/a.ts:4', 'supressão do TypeScript'),
      hatch('src/a.ts:5', 'supressão do TypeScript'),
      hatch('src/a.ts:6', 'supressão do Prettier'),
      hatch('src/a.ts:7', 'supressão do jscpd'),
      hatch('src/a.ts:8', 'cast para any'),
      hatch('src/a.ts:9', 'cast duplo (unknown)'),
    ]);
  });

  test('[POLICY-BUS-U02] a line with several hatches yields one finding per hatch', () => {
    const change = code('src/b.ts', [`x ${CAST_ANY}; // ${TS_IGNORE} ${ESLINT_OFF}`]);
    expect(diffFindings([change])).toStrictEqual([
      hatch('src/b.ts:1', 'supressão de lint'),
      hatch('src/b.ts:1', 'supressão do TypeScript'),
      hatch('src/b.ts:1', 'cast para any'),
    ]);
  });

  test('[POLICY-BUS-U03] the casts are found with any amount of whitespace between the words', () => {
    const change = code('src/c.ts', [`x as  \tany;`, `y as \t unknown   as T;`]);
    expect(diffFindings([change])).toStrictEqual([
      hatch('src/c.ts:1', 'cast para any'),
      hatch('src/c.ts:2', 'cast duplo (unknown)'),
    ]);
  });

  test('[POLICY-BUS-U04] lookalikes of the hatches are not findings', () => {
    const change = code('src/d.ts', [
      'const has = 1; // it has anything',
      'const alias = 2; // alias any',
      `// ${TS_IGNORE}d and ${TS_NOCHECK}er`,
      'const a = b as unknownish as T;',
      'const c = d as anything;',
      'const e = f bas any;',
    ]);
    expect(diffFindings([change])).toStrictEqual([]);
  });

  test('[POLICY-BUS-U05] the hatches are looked for in every kind of code file', () => {
    const paths = [
      'a.js',
      'b.jsx',
      'c.ts',
      'd.tsx',
      'e.mjs',
      'f.cjs',
      'g.mts',
      'h.cts',
      'i.mtsx',
      'j.cjsx',
    ];
    expect(diffFindings(paths.map((path) => code(path, [`x ${CAST_ANY}`])))).toStrictEqual(
      paths.map((path) => hatch(`${path}:1`, 'cast para any')),
    );
  });

  test('[POLICY-BUS-U06] files that are not code are not checked for hatches', () => {
    const paths = ['README.md', 'notes.ts.md', 'docs/charts', 'a.json', 'b.xts', 'c.tss'];
    expect(diffFindings(paths.map((path) => code(path, [`x ${CAST_ANY}`])))).toStrictEqual([]);
  });

  test('[POLICY-BUS-U07] the finding points at the number of the added line', () => {
    const change: Change = {
      path: 'src/e.ts',
      added: [
        { line: 12, text: 'const ok = 1;' },
        { line: 40, text: `// ${PRETTIER_OFF}` },
      ],
      before: 'x',
      after: 'y',
    };
    expect(diffFindings([change])).toStrictEqual([hatch('src/e.ts:40', 'supressão do Prettier')]);
  });
});

describe('diffFindings: guarded files', () => {
  test('[POLICY-BUS-U08] a change in any file that defines the gates needs a person', () => {
    const paths = [
      '.oxlintrc.json',
      '.prettierrc.json',
      '.prettierignore',
      'tsconfig.base.json',
      'vitest.config.mts',
      'tools/quality/vitest.config.mts',
      '.quality/quality.json',
      '.quality/hooks/pre-commit',
      'tools/quality/src/gates/lint.json',
      '.github/workflows/ci.yml',
    ];
    expect(diffFindings(paths.map((path) => file(path, 'a', 'b')))).toStrictEqual(
      paths.map((path) =>
        human(path, 'Mudança num arquivo que define os gates de qualidade.', GUARD_HINT),
      ),
    );
  });

  test('[POLICY-BUS-U09] files that only resemble the guarded ones need nobody', () => {
    const paths = [
      'sub/.oxlintrc.json',
      '.oxlintrc.json.bak',
      'sub/.prettierrc.json',
      '.prettierrc.json.bak',
      'sub/.prettierignore',
      '.prettierignore.bak',
      'sub/tsconfig.base.json',
      'tsconfig.base.json.bak',
      'sub/vitest.config.mts',
      'vitest.config.mts.bak',
      'tools/quality/vitest.config.mts.bak',
      'sub/tools/quality/vitest.config.mts',
      'sub/.quality/quality.json',
      '.quality/quality.json.bak',
      'sub/.quality/hooks/pre-commit',
      'sub/tools/quality/src/a.json',
      'tools/quality/README.md',
      'sub/.github/ci.yml',
      'tsconfig.json',
    ];
    expect(diffFindings(paths.map((path) => file(path, 'a', 'b')))).toStrictEqual([]);
  });

  test('[POLICY-BUS-U10] a guarded code file with a hatch yields the FIX and the HUMAN findings', () => {
    const change = code('tools/quality/src/x.ts', [`// ${JSCPD_OFF}`]);
    expect(diffFindings([change])).toStrictEqual([
      hatch('tools/quality/src/x.ts:1', 'supressão do jscpd'),
      human(
        'tools/quality/src/x.ts',
        'Mudança num arquivo que define os gates de qualidade.',
        GUARD_HINT,
      ),
    ]);
  });
});

describe('diffFindings: dependencies', () => {
  test('[POLICY-BUS-U11] versions that are not exact are FIX, in every dependency section', () => {
    const before = manifest({
      dependencies: { a: '1.0.0', b: '1.0.0' },
      devDependencies: { c: '1.0.0' },
      optionalDependencies: { d: '1.0.0', e: '1.0.0', f: '1.0.0' },
    });
    const after = manifest({
      dependencies: { a: '^1.0.0', b: '~1.0.0' },
      devDependencies: { c: 'latest' },
      optionalDependencies: { d: 'v1.2.3', e: '1.2.3.4', f: 'workspace:^' },
    });
    expect(diffFindings([file('package.json', before, after)])).toStrictEqual([
      range('a', '^1.0.0'),
      range('b', '~1.0.0'),
      range('c', 'latest'),
      range('d', 'v1.2.3'),
      range('e', '1.2.3.4'),
      range('f', 'workspace:^'),
    ]);
  });

  test('[POLICY-BUS-U12] exact versions, prereleases and workspace:* pass', () => {
    const content = manifest({
      dependencies: { a: '10.20.30', b: '1.2.3-beta.10' },
      devDependencies: { c: '0.0.1-rc_1' },
      optionalDependencies: { d: 'workspace:*' },
    });
    expect(diffFindings([file('package.json', content, content)])).toStrictEqual([]);
  });

  test('[POLICY-BUS-U13] every dependency that was not there before needs a person', () => {
    const before = manifest({ dependencies: { kept: '1.0.0' } });
    const after = manifest({
      dependencies: { kept: '1.0.0', a: '1.0.0' },
      devDependencies: { b: '2.0.0' },
      optionalDependencies: { c: '3.0.0' },
    });
    expect(diffFindings([file('apps/x/package.json', before, after)])).toStrictEqual([
      newDependency('apps/x/package.json', 'a'),
      newDependency('apps/x/package.json', 'b'),
      newDependency('apps/x/package.json', 'c'),
    ]);
  });

  test('[POLICY-BUS-U14] in a new manifest every dependency is new, and ranges come first', () => {
    const after = manifest({ dependencies: { a: '1.0.0', b: '^2.0.0' } });
    expect(diffFindings([file('package.json', undefined, after)])).toStrictEqual([
      range('b', '^2.0.0'),
      newDependency('package.json', 'a'),
      newDependency('package.json', 'b'),
    ]);
  });

  test('[POLICY-BUS-U15] a deleted manifest, or a file that only ends like one, is not checked', () => {
    const content = manifest({ dependencies: { a: '^1.0.0' } });
    expect(
      diffFindings([file('package.json', content), file('package.json.bak', undefined, content)]),
    ).toStrictEqual([]);
  });

  test('[POLICY-BUS-U16] a dependency that moved between sections is not new', () => {
    const before = manifest({ devDependencies: { a: '1.0.0' } });
    const after = manifest({ dependencies: { a: '1.0.0' } });
    expect(diffFindings([file('package.json', before, after)])).toStrictEqual([]);
  });
});

describe('diffFindings: test definitions', () => {
  test('[POLICY-BUS-U17] a target that left the definitions needs a person', () => {
    const before = definitions({ 'src/a.ts': ALL, 'src/b.ts': NONE });
    const after = definitions({ 'src/b.ts': NONE });
    expect(diffFindings([file(DEFINITIONS, before, after)])).toStrictEqual([
      human(
        DEFINITIONS,
        'O alvo src/a.ts saiu das definições.',
        'Uma pessoa confirma que o arquivo deixou de existir (IMAGO_APPROVED=1).',
      ),
    ]);
  });

  test('[POLICY-BUS-U18] each category turned off needs a person; turning one on does not', () => {
    const before = definitions({ 'src/a.ts': ALL, 'src/b.ts': NONE });
    const after = definitions({ 'src/a.ts': NONE, 'src/b.ts': ALL });
    const hint = 'Uma pessoa aprova desligar uma categoria (IMAGO_APPROVED=1).';
    expect(diffFindings([file(`tools/quality/${DEFINITIONS}`, before, after)])).toStrictEqual([
      human(
        `tools/quality/${DEFINITIONS}`,
        'A categoria business de src/a.ts foi desligada.',
        hint,
      ),
      human(
        `tools/quality/${DEFINITIONS}`,
        'A categoria validation de src/a.ts foi desligada.',
        hint,
      ),
      human(
        `tools/quality/${DEFINITIONS}`,
        'A categoria contract de src/a.ts foi desligada.',
        hint,
      ),
    ]);
  });

  test('[POLICY-BUS-U19] deleting the definitions removes every target', () => {
    const before = definitions({ 'src/a.ts': ALL });
    expect(diffFindings([file(DEFINITIONS, before)])).toStrictEqual([
      human(
        DEFINITIONS,
        'O alvo src/a.ts saiu das definições.',
        'Uma pessoa confirma que o arquivo deixou de existir (IMAGO_APPROVED=1).',
      ),
    ]);
  });

  test('[POLICY-BUS-U20] new definitions, or unchanged ones, need nobody', () => {
    const content = definitions({ 'src/a.ts': ALL });
    expect(
      diffFindings([file(DEFINITIONS, undefined, content), file(DEFINITIONS, content, content)]),
    ).toStrictEqual([]);
  });

  test('[POLICY-BUS-U29] a target moved from unit to e2e leaves the mutation and needs a person', () => {
    const targets = { 'src/a.ts': ALL, 'src/b.ts': NONE, 'src/c.ts': NONE, 'src/d.ts': NONE };
    const before = definitions(targets, { 'src/c.ts': 'e2e', 'src/d.ts': 'e2e' });
    const after = definitions(
      { ...targets, 'src/a.ts': { ...ALL, contract: false } },
      { 'src/a.ts': 'e2e', 'src/b.ts': 'unit', 'src/d.ts': 'e2e' },
    );
    expect(diffFindings([file(DEFINITIONS, before, after)])).toStrictEqual([
      human(
        DEFINITIONS,
        'A categoria contract de src/a.ts foi desligada.',
        'Uma pessoa aprova desligar uma categoria (IMAGO_APPROVED=1).',
      ),
      human(
        DEFINITIONS,
        'src/a.ts passou a e2e: sai da mutação.',
        'Uma pessoa confirma que o arquivo só conduz um programa externo, sem lógica própria (IMAGO_APPROVED=1).',
      ),
    ]);
  });

  test('[POLICY-BUS-U21] a file that only resembles the definitions is not checked', () => {
    const before = definitions({ 'src/a.ts': ALL });
    expect(diffFindings([file('.quality/tests/definitions.json.bak', before, '{}')])).toStrictEqual(
      [],
    );
  });
});

describe('diffFindings: baseline', () => {
  test('[POLICY-BUS-U22] lost cases, lost assertions and lower mutation scores need a person', () => {
    const before = baseline({ 'A-BUS-U01': 2, 'A-BUS-U02': 3, 'A-BUS-U03': 1 }, { 'a.ts': 90 });
    const after = baseline({ 'A-BUS-U02': 1, 'A-BUS-U03': 4 }, { 'a.ts': 85 });
    expect(diffFindings([file(BASELINE, before, after)])).toStrictEqual([
      baselineLoss('o caso A-BUS-U01 (a.spec.ts) sumiu'),
      baselineLoss('o caso A-BUS-U02 caiu de 3 para 1 asserções'),
      baselineLoss('o score de mutação de a.ts caiu de 90% para 85%'),
    ]);
  });

  test('[POLICY-BUS-U23] a new, deleted or unrelated baseline needs nobody', () => {
    const content = baseline({ 'A-BUS-U01': 2 }, { 'a.ts': 90 });
    expect(
      diffFindings([
        file(BASELINE, undefined, content),
        file(BASELINE, content),
        file('.quality/tests/baseline.json.bak', content, baseline({}, {})),
      ]),
    ).toStrictEqual([]);
  });

  test('[POLICY-BUS-U24] a baseline without losses needs nobody', () => {
    const before = baseline({ 'A-BUS-U01': 2 }, { 'a.ts': 90 });
    const after = baseline({ 'A-BUS-U01': 2, 'A-BUS-U02': 1 }, { 'a.ts': 95, 'b.ts': 80 });
    expect(diffFindings([file(`tools/quality/${BASELINE}`, before, after)])).toStrictEqual([]);
  });
});

describe('diffFindings: several changes', () => {
  test('[POLICY-BUS-U25] findings follow the order of the changes, and no changes yield none', () => {
    expect(diffFindings([])).toStrictEqual([]);
    expect(
      diffFindings([file('.prettierignore', 'a', 'b'), code('src/z.ts', [`// ${OXLINT_OFF}`])]),
    ).toStrictEqual([
      human('.prettierignore', 'Mudança num arquivo que define os gates de qualidade.', GUARD_HINT),
      hatch('src/z.ts:1', 'supressão de lint'),
    ]);
  });
});

describe('blocking', () => {
  const fixes = fix('src/a.ts:1', 'Linha nova com supressão de lint.', HATCH_HINT);
  const people = human('.prettierignore', 'Mudança.', GUARD_HINT);

  test('[POLICY-BUS-U26] without approval every finding blocks', () => {
    expect(blocking([fixes, people], false)).toStrictEqual([fixes, people]);
  });

  test('[POLICY-BUS-U27] with approval only the FIX findings block', () => {
    expect(blocking([people, fixes, people], true)).toStrictEqual([fixes]);
  });

  test('[POLICY-BUS-U28] nothing found means nothing blocks', () => {
    expect(blocking([], false)).toStrictEqual([]);
    expect(blocking([people], true)).toStrictEqual([]);
  });
});
