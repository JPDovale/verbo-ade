import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { readSource, type SourceFile } from '../shared/source.js';
import { platformProblems, systemAdapterProblems } from './platform.js';
import { loadApp } from './project.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function folder(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-platform-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return root;
}

function sourceOf(path: string, code: string): SourceFile {
  return readSource(folder({ [path]: code }), path);
}

const HINT =
  'A montagem escolhe o adapter de cada sistema (um adapter por sistema, ou o que ele precisa por opção): o código fora dela não pergunta em que sistema roda.';

function S022(location: string, message: string, hint = HINT) {
  return { code: 'VERBO-S022', location, message, hint };
}

const FILE = 'src/server/shared/providers/meter/adapters/proc.adapter.ts';
const LINUX = 'src/server/shared/providers/meter/adapters/linux-proc.adapter.ts';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'server/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'server/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

describe('platformProblems', () => {
  test('[PLATFO-BUS-U01] reading the system, importing it from node:os or naming one is reported at its line', () => {
    const source = sourceOf(
      FILE,
      [
        "import { platform, homedir } from 'node:os';",
        'const a = process.platform;',
        'const b = process.arch;',
        "const c = host === 'win32';",
        "const d = 'linux-musl';",
        '',
      ].join('\n'),
    );
    expect(platformProblems(source)).toStrictEqual([
      S022(`${FILE}:2`, 'process.platform lido fora da montagem.'),
      S022(`${FILE}:3`, 'process.arch lido fora da montagem.'),
      S022(`${FILE}:1`, 'O sistema é lido do node:os fora da montagem.'),
      S022(`${FILE}:4`, 'O código compara o sistema (win32) fora da montagem.'),
    ]);
  });

  test('[PLATFO-BUS-U02] reading /proc or /sys is only for an adapter of Linux', () => {
    const code =
      'const a = read(`/proc/${pid}/stat`);\nconst b = "/sys/class";\nconst c = "/procs";\n';
    expect([
      platformProblems(sourceOf(FILE, code)),
      platformProblems(sourceOf(LINUX, code)),
    ]).toStrictEqual([
      [
        S022(`${FILE}:1`, 'O código lê /proc/ (só no Linux) fora da montagem.'),
        S022(`${FILE}:2`, 'O código lê /sys/ (só no Linux) fora da montagem.'),
      ],
      [],
    ]);
  });

  test('[PLATFO-BUS-U03] a provider with an adapter of one system has one for each system', () => {
    const adapters = 'src/server/shared/providers';
    const project = loadApp(
      folder({
        [`${adapters}/meter/meter.provider.ts`]: 'export abstract class MeterProvider {}\n',
        [LINUX]: 'export {};\n',
        [`${adapters}/meter/adapters/macos-ps.adapter.ts`]: 'export {};\n',
        [`${adapters}/services/services.provider.ts`]:
          'export abstract class ServicesProvider {}\n',
        [`${adapters}/services/adapters/linux-systemd.adapter.ts`]: 'export {};\n',
        [`${adapters}/services/adapters/macos-launchd.adapter.ts`]: 'export {};\n',
        [`${adapters}/services/adapters/windows-task.adapter.ts`]: 'export {};\n',
        [`${adapters}/clock/clock.provider.ts`]: 'export abstract class ClockProvider {}\n',
        [`${adapters}/clock/adapters/system.adapter.ts`]: 'export {};\n',
      }),
      MANIFEST,
    );
    expect(systemAdapterProblems(project)).toStrictEqual([
      S022(
        `${adapters}/meter`,
        'O provider tem adapter de linux, macos, mas não de windows.',
        'Um adapter por sistema (linux-, macos-, windows-), e a montagem escolhe o da máquina.',
      ),
    ]);
  });
});
