import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SuggestService } from './suggest.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-suggest-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um projeto com os arquivos dados (caminho → conteúdo). */
function project(files: Readonly<Record<string, string>>): string {
  const dir = folder();
  Object.entries(files).forEach(([name, text]) => writeFileSync(join(dir, name), text));
  return dir;
}

/** O cabeçalho que toda sugestão traz. */
const HEADER = [
  '# Como a aplicação sobe num sandbox do Verbo ADE.',
  '# Cada sandbox é uma cópia limpa do repositório, com portas só dele: a aplicação precisa',
  '# ler as portas das variáveis abaixo. Em env e nos arquivos de copy, ${VARIAVEL} vira a',
  '# porta do sandbox, e as portas de sempre (default, as publicadas nos composes) viram as',
  '# dele; ${SANDBOX_ID} e ${SANDBOX_NAME} dizem qual é ele.',
  'version: 1',
];

describe('SuggestService', () => {
  test('[SUGGES-BUS-U01] a pnpm project with a dev script and port variables in the .env files', () => {
    const dir = project({
      'package.json': JSON.stringify({ scripts: { dev: 'vite', start: 'node .' } }),
      'pnpm-lock.yaml': 'lockfileVersion: 9\n',
      'package-lock.json': '{}',
      '.env.example': 'API_PORT=3000\n  export WEB_PORT = 5173\nDATABASE_URL=postgres://x\n',
      '.env': 'API_PORT=3001\nDB_PORT=5432\n# OLD_PORT=1\n',
    });
    expect(new SuggestService(new FsAdapter('/')).execute(dir)).toBe(
      [
        ...HEADER,
        'setup:',
        '  - pnpm install',
        'run: pnpm run dev',
        'ports:',
        '  - env: API_PORT',
        '    open: true',
        '    default: 3000',
        '  - env: WEB_PORT',
        '    default: 5173',
        '  - env: DB_PORT',
        '    default: 5432',
        'env: {}',
        'copy:',
        '  - .env',
        'compose: []',
        '',
      ].join('\n'),
    );
  });

  test('[SUGGES-BUS-U02] an npm project with only a start script and no .env files', () => {
    const dir = project({
      'package.json': JSON.stringify({ name: 'api', scripts: { start: 'node server.js' } }),
      'package-lock.json': '{}',
    });
    expect(new SuggestService(new FsAdapter('/')).execute(dir)).toBe(
      [
        ...HEADER,
        'setup:',
        '  - npm install',
        'run: npm start',
        'ports:',
        '  - env: PORT',
        '    open: true',
        'env: {}',
        'copy: []',
        'compose: []',
        '',
      ].join('\n'),
    );
  });

  test('[SUGGES-BUS-U03] a yarn package without scripts still runs dev', () => {
    const dir = project({ 'package.json': '{"name": "web"}', 'yarn.lock': '' });
    expect(new SuggestService(new FsAdapter('/')).execute(dir)).toBe(
      [
        ...HEADER,
        'setup:',
        '  - yarn install',
        'run: yarn run dev',
        'ports:',
        '  - env: PORT',
        '    open: true',
        'env: {}',
        'copy: []',
        'compose: []',
        '',
      ].join('\n'),
    );
  });

  test('[SUGGES-BUS-U04] a project without package.json gets placeholders to fill in', () => {
    const dir = project({ '.env.sample': 'HTTP_PORT=8080\n' });
    mkdirSync(join(dir, 'src'));
    expect(new SuggestService(new FsAdapter('/')).execute(dir)).toBe(
      [
        ...HEADER,
        'setup:',
        '  # - o comando que instala as dependências',
        'run: "o comando que sobe a aplicação"',
        'ports:',
        '  - env: HTTP_PORT',
        '    open: true',
        '    default: 8080',
        'env: {}',
        'copy: []',
        'compose: []',
        '',
      ].join('\n'),
    );
  });

  test('[SUGGES-BUS-U05] a monorepo: the .env files of the apps are copied, their ports and composes are found', () => {
    const dir = project({
      'package.json': JSON.stringify({ scripts: { dev: 'turbo run dev' } }),
      'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    });
    mkdirSync(join(dir, 'apps/api'), { recursive: true });
    mkdirSync(join(dir, 'apps/web'), { recursive: true });
    writeFileSync(join(dir, 'apps/api/.env'), 'PORT="6060"\nREDIS_PORT=6379\n');
    writeFileSync(join(dir, 'apps/api/docker-compose.yml'), 'services: {}\n');
    writeFileSync(join(dir, 'apps/api/docker-compose.prod.yml'), 'services: {}\n');
    writeFileSync(join(dir, 'apps/web/.env.example'), 'VITE_PORT=5173\n');
    expect(new SuggestService(new FsAdapter('/')).execute(dir)).toBe(
      [
        ...HEADER,
        'setup:',
        '  - pnpm install',
        'run: pnpm run dev',
        'ports:',
        '  - env: PORT',
        '    open: true',
        '    default: 6060',
        '  - env: REDIS_PORT',
        '    default: 6379',
        '  - env: VITE_PORT',
        '    default: 5173',
        'env: {}',
        'copy:',
        '  - apps/api/.env',
        'compose:',
        '  - apps/api/docker-compose.yml',
        '',
      ].join('\n'),
    );
  });
});
