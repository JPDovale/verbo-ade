import { describe, expect, test } from 'vitest';
import {
  deadCodeOutcome,
  duplicationOutcome,
  formatOutcome,
  knipConfig,
  lintOutcome,
  MIN_LINES,
  MIN_TOKENS,
  typesOutcome,
} from './reports.js';

const TYPE_HINT = 'Corrija o tipo (sem cast, sem @ts-…).';
const LINT_HINT = 'Corrija o código; nenhuma regra é desligada por comentário.';
const CLONE_HINT = 'Reaproveite o código que já existe (uma função, um tipo) em vez de copiá-lo.';

function ran(status: number | null, stdout = '', stderr = '') {
  return { status, stdout, stderr };
}

function found(code: string, location: string, message: string, hint: string) {
  return { code, location, message, hint };
}

function failed(name: string, problems: readonly ReturnType<typeof found>[]) {
  return { name, status: 'fail', detail: `${problems.length} problema(s)`, problems };
}

const STRING_TO_NUMBER = "Type 'string' is not assignable to type 'number'.";

describe('typesOutcome', () => {
  test('[PARSE-BUS-U01] projects that exit with 0 pass, whatever they print', () => {
    const runs = [
      { args: ['-b', 'tools/quality'], result: ran(0) },
      { args: ['-p', 'a.json'], result: ran(0, `a.ts(1,1): error TS2322: ${STRING_TO_NUMBER}`) },
    ];
    expect(typesOutcome(runs)).toStrictEqual({
      name: 'types',
      status: 'pass',
      detail: 'sem erros de tipo',
      problems: [],
    });
  });

  test('[PARSE-BUS-U02] every diagnostic of every project is a problem, in the order of the projects', () => {
    const runs = [
      {
        args: ['-p', 'a.json'],
        result: ran(
          2,
          `src/main/a.ts(11,14): error TS2322: ${STRING_TO_NUMBER}\nFound 1 error.\n`,
          "  src/main/b.ts(3,1): error TS2304: Cannot find name 'x'.  \n",
        ),
      },
      { args: ['-p', 'b.json'], result: ran(0) },
      {
        args: ['-b', 'tools/quality'],
        result: ran(1, "src/c (dir)/c.ts(20,2): error TS1005: ';' expected.\n"),
      },
    ];
    expect(typesOutcome(runs)).toStrictEqual(
      failed('types', [
        found('TS2322', 'src/main/a.ts:11', STRING_TO_NUMBER, TYPE_HINT),
        found('TS2304', 'src/main/b.ts:3', "Cannot find name 'x'.", TYPE_HINT),
        found('TS1005', 'src/c (dir)/c.ts:20', "';' expected.", TYPE_HINT),
      ]),
    );
  });

  test('[PARSE-BUS-U03] a project that fails without diagnostics is a problem with the command and the output', () => {
    const runs = [
      {
        args: ['--noEmit', '-p', 'tsconfig.web.json'],
        result: ran(1, '\nerror TS5058: The specified path does not exist.\n', ' more\n'),
      },
      { args: ['-b', 'x'], result: ran(null) },
    ];
    expect(typesOutcome(runs)).toStrictEqual(
      failed('types', [
        found(
          'tsc',
          '--noEmit -p tsconfig.web.json',
          'error TS5058: The specified path does not exist.\n more',
          'Corrija o erro do TypeScript.',
        ),
        found('tsc', '-b x', '', 'Corrija o erro do TypeScript.'),
      ]),
    );
  });

  test('[PARSE-BUS-U04] lines that only look like a diagnostic are not one', () => {
    const runs = [
      {
        args: ['-p', 'a.json'],
        result: ran(
          1,
          [
            `a.ts(1,1): warning TS2322: ${STRING_TO_NUMBER}`,
            `a.ts(1): error TS2322: ${STRING_TO_NUMBER}`,
            `a.ts(1,1): error 2322: ${STRING_TO_NUMBER}`,
            `x a.ts(1,1): error TS2322: ${STRING_TO_NUMBER} y`,
          ].join('\n'),
        ),
      },
    ];
    expect(typesOutcome(runs).problems).toStrictEqual([
      found('TS2322', 'x a.ts:1', `${STRING_TO_NUMBER} y`, TYPE_HINT),
    ]);
  });
});

describe('lintOutcome', () => {
  test('[PARSE-BUS-U05] a clean run passes', () => {
    expect(lintOutcome(ran(0, 'Found 0 warnings and 0 errors.\n'))).toStrictEqual({
      name: 'lint',
      status: 'pass',
      detail: 'sem problemas de lint',
      problems: [],
    });
  });

  test('[PARSE-BUS-U06] errors and warnings are problems with the rule, the file, the line and the message', () => {
    const stdout = [
      'src/a.ts:12:11: `debugger` statement is not allowed [Error/eslint(no-debugger)]',
      '  lib/b c.ts:3:8: Unexpected empty block statements [Warning/eslint(no-empty)]  ',
      '',
      '2 problems',
    ].join('\n');
    expect(lintOutcome(ran(1, stdout, 'src/z.ts:1:1: ignored [Error/eslint(no-z)]'))).toStrictEqual(
      failed('lint', [
        found(
          'eslint(no-debugger)',
          'src/a.ts:12',
          '`debugger` statement is not allowed',
          LINT_HINT,
        ),
        found('eslint(no-empty)', 'lib/b c.ts:3', 'Unexpected empty block statements', LINT_HINT),
      ]),
    );
  });

  test('[PARSE-BUS-U07] diagnostics fail even when oxlint exits with 0', () => {
    const stdout = 'src/a.ts:2:1: Unexpected empty block statements [Warning/eslint(no-empty)]\n';
    expect(lintOutcome(ran(0, stdout))).toStrictEqual(
      failed('lint', [
        found('eslint(no-empty)', 'src/a.ts:2', 'Unexpected empty block statements', LINT_HINT),
      ]),
    );
  });

  test('[PARSE-BUS-U08] a failure without diagnostics is a single problem with the whole output', () => {
    const stdout = 'src/b.ts:1:1: Unused directive. [Warning]\n\n1 problem\n';
    expect(lintOutcome(ran(1, stdout, 'and more\n'))).toStrictEqual(
      failed('lint', [
        found(
          'oxlint',
          '.',
          'src/b.ts:1:1: Unused directive. [Warning]\n\n1 problem\nand more',
          'Corrija o erro do oxlint.',
        ),
      ]),
    );
  });

  test('[PARSE-BUS-U09] lines that only look like a diagnostic are not one', () => {
    const stdout = [
      'src/a.ts:2: missing column [Error/eslint(x)]',
      'src/a.ts:2:1: unknown severity [Info/eslint(x)]',
      'src/a.ts:2:1: no rule [Error/]',
      'src/a.ts:2:1: trailing [Error/eslint(x)] text',
    ].join('\n');
    expect(lintOutcome(ran(0, stdout))).toStrictEqual({
      name: 'lint',
      status: 'pass',
      detail: 'sem problemas de lint',
      problems: [],
    });
  });
});

function unformatted(file: string) {
  return found('format', file, 'O arquivo não está formatado.', 'Rode `pnpm format`.');
}

describe('formatOutcome', () => {
  test('[PARSE-BUS-U10] a run that exits with 0 passes, warnings included', () => {
    expect(formatOutcome(ran(0, 'Checking formatting...\n', '[warn] src/a.ts\n'))).toStrictEqual({
      name: 'format',
      status: 'pass',
      detail: 'tudo formatado',
      problems: [],
    });
  });

  test('[PARSE-BUS-U11] every file Prettier warns about is a problem, without the summary line', () => {
    const stderr = [
      '[warn] src/b.ts',
      '  [warn] lib/c d.ts  ',
      '[warn] Code style issues found in 2 files. Run Prettier with --write to fix.',
      '[warn]',
      'warn src/e.ts',
      ' x [warn] src/f.ts',
    ].join('\n');
    expect(
      formatOutcome(ran(1, 'Checking formatting...\n[warn] src/a.ts\n', stderr)),
    ).toStrictEqual(
      failed('format', [
        unformatted('src/a.ts'),
        unformatted('src/b.ts'),
        unformatted('lib/c d.ts'),
      ]),
    );
  });

  test('[PARSE-BUS-U12] a failure without a file is a single problem with the whole output', () => {
    const stdout = 'Checking formatting...\n';
    const stderr = '[error] src/d.ts: SyntaxError: Variable declaration expected. (1:14)\n';
    expect(formatOutcome(ran(2, stdout, stderr))).toStrictEqual(
      failed('format', [
        found(
          'prettier',
          '.',
          'Checking formatting...\n[error] src/d.ts: SyntaxError: Variable declaration expected. (1:14)',
          'Corrija o erro do Prettier.',
        ),
      ]),
    );
  });
});

function fragment(name: string, start: number, end: number) {
  return { name, start, end };
}

function clone(
  firstFile: ReturnType<typeof fragment>,
  secondFile: ReturnType<typeof fragment>,
  lines: number,
) {
  return { format: 'typescript', lines, firstFile, secondFile };
}

describe('duplicationOutcome', () => {
  test('[PARSE-BUS-U13] the thresholds: 10 lines and 70 tokens', () => {
    expect([MIN_LINES, MIN_TOKENS]).toStrictEqual([10, 70]);
  });

  test('[PARSE-BUS-U14] a report without clones passes', () => {
    const pass = {
      name: 'duplication',
      status: 'pass',
      detail: 'nenhum bloco de 10+ linhas repetido',
      problems: [],
    };
    expect(duplicationOutcome('/repo', '{"duplicates":[]}', ran(0))).toStrictEqual(pass);
    expect(duplicationOutcome('/repo', '{"statistics":{}}', ran(0))).toStrictEqual(pass);
  });

  test('[PARSE-BUS-U15] every clone is a problem pointing at both copies, relative to the root', () => {
    const report = JSON.stringify({
      duplicates: [
        clone(fragment('/repo/lib/b.ts', 3, 13), fragment('/repo/src/a.ts', 1, 11), 11),
        clone(fragment('/repo/src/x.tsx', 40, 52), fragment('/repo/tools/q/src/y.ts', 7, 19), 13),
      ],
    });
    expect(duplicationOutcome('/repo', report, ran(1))).toStrictEqual(
      failed('duplication', [
        found(
          'duplicate',
          'lib/b.ts:3',
          'As linhas 3-13 repetem src/a.ts:1-11 (11 linhas).',
          CLONE_HINT,
        ),
        found(
          'duplicate',
          'src/x.tsx:40',
          'As linhas 40-52 repetem tools/q/src/y.ts:7-19 (13 linhas).',
          CLONE_HINT,
        ),
      ]),
    );
  });

  test('[PARSE-BUS-U16] without a report jscpd failed: the error carries its output', () => {
    expect(() => duplicationOutcome('/repo', undefined, ran(1, '\nboom\n', 'details\n'))).toThrow(
      'O jscpd falhou:\nboom\ndetails',
    );
  });
});

describe('knipConfig', () => {
  const entry = [
    'src/main/index.ts',
    'src/server/index.ts',
    'src/preload/index.ts',
    'src/renderer/src/main.tsx',
    'src/renderer/src/env.d.ts',
    'electron.vite.config.mts',
    'vitest.config.mts',
  ];

  test('[PARSE-BUS-U17] without the specs, they are ignored and the Vitest plugin is off', () => {
    expect(knipConfig(false)).toStrictEqual({
      workspaces: {
        '.': {
          entry,
          project: ['src/**/*.{ts,tsx}', '*.config.mts'],
          ignore: ['src/**/*.spec.{ts,tsx}', 'src/**/*.mock.ts'],
          ignoreDependencies: [
            '@testing-library/dom',
            'sherpa-onnx-node',
            'tailwindcss',
            '@fontsource-variable/geist',
            '@fontsource-variable/geist-mono',
          ],
          vitest: false,
        },
        'tools/quality': {
          entry: ['src/entries/cli.ts'],
          project: ['src/**/*.ts'],
          ignore: ['src/**/*.spec.ts'],
          vitest: false,
        },
      },
    });
  });

  test('[PARSE-BUS-U18] with the specs, nothing is ignored and the plugins are the default', () => {
    expect(knipConfig(true)).toStrictEqual({
      workspaces: {
        '.': {
          entry,
          project: ['src/**/*.{ts,tsx}', '*.config.mts'],
          ignore: [],
          ignoreDependencies: [
            '@testing-library/dom',
            'sherpa-onnx-node',
            'tailwindcss',
            '@fontsource-variable/geist',
            '@fontsource-variable/geist-mono',
          ],
        },
        'tools/quality': {
          entry: ['src/entries/cli.ts'],
          project: ['src/**/*.ts'],
          ignore: [],
        },
      },
    });
  });
});

function knip(issues: readonly Record<string, unknown>[]) {
  return ran(0, JSON.stringify({ files: [], issues }));
}

const EMPTY = knip([]);

/** Um arquivo do relatório com um achado de cada tipo que o Knip conhece. */
function everyIssue(file: string) {
  return {
    file,
    files: [{ name: file }],
    dependencies: [{ name: 'dep', line: 7 }],
    devDependencies: [{ name: 'dev', line: 11 }],
    optionalPeerDependencies: [{ name: 'peer', line: 12 }],
    unlisted: [{ name: 'left-pad', line: 1 }],
    binaries: [{ name: 'ghostbin' }],
    unresolved: [{ name: './missing.js', line: 3 }],
    exports: [{ name: 'unused', line: 4 }],
    nsExports: [{ name: 'ns', line: 5 }],
    types: [{ name: 'Unused', line: 6 }],
    nsTypes: [{ name: 'NsType', line: 8 }],
    enumMembers: [{ name: 'Green', line: 9 }],
    duplicates: [
      [
        { name: 'used', line: 1 },
        { name: 'default', line: 10 },
      ],
    ],
    classMembers: [{ name: 'method', line: 2 }],
    catalog: 'not a list',
  };
}

const CODE_FINDINGS = [
  found('unused-file', 'src/a.ts', 'Nada importa este arquivo.', 'Apague-o, ou use-o.'),
  found(
    'unused-dependency',
    'src/a.ts:7',
    'A dependência "dep" não é usada.',
    'Remova-a do package.json.',
  ),
  found(
    'unused-export',
    'src/a.ts:4',
    'O export "unused" não é usado.',
    'Tire o export (ou o código).',
  ),
  found(
    'unused-export',
    'src/a.ts:5',
    'O export "ns" não é usado.',
    'Tire o export (ou o código).',
  ),
  found(
    'unused-type',
    'src/a.ts:6',
    'O tipo exportado "Unused" não é usado.',
    'Tire o export (ou o tipo).',
  ),
  found(
    'unused-type',
    'src/a.ts:8',
    'O tipo exportado "NsType" não é usado.',
    'Tire o export (ou o tipo).',
  ),
  found('unused-enum-member', 'src/a.ts:9', 'O membro "Green" não é usado.', 'Remova-o.'),
  found(
    'duplicate-export',
    'src/a.ts:1',
    '"used = default" é exportado mais de uma vez.',
    'Exporte uma vez só.',
  ),
];

const SPECS_FINDINGS = [
  found(
    'unused-dependency',
    'src/a.ts:11',
    'A dependência de desenvolvimento "dev" não é usada.',
    'Remova-a do package.json.',
  ),
  found(
    'unlisted-dependency',
    'src/a.ts:1',
    '"left-pad" é usado mas não está no package.json.',
    'Declare-o no package.json (versão exata).',
  ),
  found(
    'unlisted-binary',
    'src/a.ts',
    'O binário "ghostbin" é usado mas nenhuma dependência o fornece.',
    'Declare o pacote que o fornece.',
  ),
  found(
    'unresolved-import',
    'src/a.ts:3',
    'O import "./missing.js" não resolve.',
    'Corrija o caminho.',
  ),
];

describe('deadCodeOutcome', () => {
  test('[PARSE-BUS-U19] two passes without issues pass, with or without the issues list', () => {
    const pass = {
      name: 'dead-code',
      status: 'pass',
      detail: 'nenhum arquivo, export ou dependência sem uso',
      problems: [],
    };
    expect(deadCodeOutcome(EMPTY, EMPTY)).toStrictEqual(pass);
    expect(deadCodeOutcome(ran(0, '{}'), ran(0, '{"files":[]}'))).toStrictEqual(pass);
  });

  test('[PARSE-BUS-U20] the pass without specs answers files, exports, types, members and dependencies', () => {
    expect(deadCodeOutcome(knip([everyIssue('src/a.ts')]), EMPTY)).toStrictEqual(
      failed('dead-code', CODE_FINDINGS),
    );
  });

  test('[PARSE-BUS-U21] the pass with specs answers devDependencies, unlisted packages, binaries and imports', () => {
    expect(deadCodeOutcome(EMPTY, knip([everyIssue('src/a.ts')]))).toStrictEqual(
      failed('dead-code', SPECS_FINDINGS),
    );
  });

  test('[PARSE-BUS-U22] both passes together: the code findings first, each finding once', () => {
    const repeated = {
      file: 'src/b.ts',
      exports: [{ name: 'twice', line: 2 }],
      nsExports: [{ name: 'twice', line: 2 }],
    };
    const report = knip([everyIssue('src/a.ts'), repeated]);
    expect(deadCodeOutcome(report, report)).toStrictEqual(
      failed('dead-code', [
        ...CODE_FINDINGS,
        found(
          'unused-export',
          'src/b.ts:2',
          'O export "twice" não é usado.',
          'Tire o export (ou o código).',
        ),
        ...SPECS_FINDINGS,
      ]),
    );
  });

  test('[PARSE-BUS-U23] a finding without a name is named by its file; parts without a name are blank; a kind that is not a list is skipped', () => {
    const report = knip([
      { file: 'src/c.ts', exports: [{ line: 3 }], duplicates: [[{ line: 4 }, { name: 'b' }], []] },
      { file: 'src/d.ts', types: { Color: [{ name: 'Red' }] } },
    ]);
    expect(deadCodeOutcome(report, EMPTY).problems).toStrictEqual([
      found(
        'unused-export',
        'src/c.ts:3',
        'O export "src/c.ts" não é usado.',
        'Tire o export (ou o código).',
      ),
      found(
        'duplicate-export',
        'src/c.ts:4',
        '" = b" é exportado mais de uma vez.',
        'Exporte uma vez só.',
      ),
      found(
        'duplicate-export',
        'src/c.ts',
        '"" é exportado mais de uma vez.',
        'Exporte uma vez só.',
      ),
    ]);
  });

  test('[PARSE-BUS-U24] a Knip run that fails is an error with its output, in either pass', () => {
    const broken = ran(2, '\nConfiguration error\n', 'ERROR: bad\n');
    expect(() => deadCodeOutcome(broken, EMPTY)).toThrow(
      'O Knip falhou:\nConfiguration error\nERROR: bad',
    );
    expect(() => deadCodeOutcome(EMPTY, ran(null, '', 'killed'))).toThrow('O Knip falhou:\nkilled');
  });
});
