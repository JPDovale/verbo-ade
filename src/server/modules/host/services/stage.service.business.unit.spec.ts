import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FixedMock as Clock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as Download } from '../../../shared/providers/download/mocks/scripted.mock';
import {
  ScriptedMock as Processes,
  type Ending,
  type Started,
} from '../../../shared/providers/processes/mocks/scripted.mock';
import { RecordedMock as Transport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { UpgradeRepository } from '../repositories/upgrade.repository';
import { RunService } from './run.service';
import { StageService } from './stage.service';

const RELEASES = 'https://github.com/dono/verbo-ade/releases/download';
const NAME = 'verbo-ade-server-1.3.0-linux-x64.tar.gz';
const URL = `${RELEASES}/v1.3.0/${NAME}`;
const SHA256 = 'ab'.repeat(32);
const SUMS = { [`${URL}.sha256`]: `${SHA256}  ${NAME}\n` };

const folders: string[] = [];

afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

/** Uma pasta de mentira com a pasta das versões e a dos downloads (esta, já criada). */
function places(): { readonly root: string; readonly downloads: string } {
  const base = mkdtempSync(join(tmpdir(), 'verbo-stage-'));
  folders.push(base);
  mkdirSync(join(base, 'private', 'upgrades'), { recursive: true });
  return { root: join(base, 'versions'), downloads: join(base, 'private', 'upgrades') };
}

/** Um arquivo com o texto dado, criando as pastas de cima. */
function file(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

/** O `tar` de mentira: põe na pasta do `-C` um pacote da versão dada. */
function unpacking(version: string): (started: Started) => void {
  return ({ args }) =>
    file(join(args[3] ?? '', 'verbo-ade-server', 'package.json'), `{"version":"${version}"}`);
}

/** A preparação com os dublês dados, com a sincronização da 1.3.0 já começada. */
function staging(
  download: Download,
  endings: Readonly<Record<string, Ending>> = {},
  version = '1.3.0',
) {
  const transport = new Transport();
  const upgrades = new UpgradeRepository(transport, new Clock());
  upgrades.start('1.3.0');
  const processes = new Processes(endings, { tar: unpacking(version) });
  const run = new RunService(processes, new Clock());
  const stage = new StageService(upgrades, download, run, new FsAdapter('/'));
  return { stage, processes, transport };
}

const FAILED = { version: '1.3.0', phase: 'failed', received: null, total: null } as const;

describe('StageService', () => {
  test('[STAG0-BUS-U01] reads the sha256, downloads the package checked by it, unpacks it with no owners and runs its install.sh --stage: ready, and the downloads are gone', async () => {
    const { root, downloads } = places();
    const download = new Download({ [NAME]: 2048 }, {}, false, SUMS);
    const { stage, processes } = staging(download);
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({ version: '1.3.0', phase: 'ready', received: 2048, total: 2048, error: null }),
    );
    expect(download.reads).toStrictEqual([`${URL}.sha256`]);
    expect(download.fetched).toStrictEqual([
      { url: URL, target: join(downloads, '1.3.0', NAME), sha256: SHA256 },
    ]);
    const unpacked = join(downloads, '1.3.0', 'package');
    expect(processes.started).toStrictEqual([
      {
        command: 'tar',
        args: ['-xzf', join(downloads, '1.3.0', NAME), '-C', unpacked, '--no-same-owner'],
        env: {},
      },
      {
        command: join(unpacked, 'verbo-ade-server', 'install.sh'),
        args: ['--stage'],
        env: { VERBO_SERVER_HOME: join(root, 'current') },
      },
    ]);
    expect(existsSync(downloads)).toBe(false);
  });

  test('[STAG0-BUS-U02] a version already whole on disk is not downloaded: its own install.sh --stage runs', async () => {
    const { root, downloads } = places();
    file(join(root, '1.3.0', 'bin', 'node'), '');
    file(join(root, '1.3.0', 'out', 'main', 'server.js'), '');
    file(join(root, '1.3.0', 'install.sh'), '');
    file(join(root, '1.3.0', 'package.json'), '{"version":"1.3.0"}');
    const download = new Download({}, {}, false, SUMS);
    const { stage, processes } = staging(download);
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({ version: '1.3.0', phase: 'ready', received: null, total: null, error: null }),
    );
    expect([download.reads, download.fetched]).toStrictEqual([[], []]);
    expect(processes.started).toStrictEqual([
      {
        command: join(root, '1.3.0', 'install.sh'),
        args: ['--stage'],
        env: { VERBO_SERVER_HOME: join(root, 'current') },
      },
    ]);
  });

  test('[STAG0-BUS-U03] a version on disk that is not whole (no Node, or another version inside) is downloaded again', async () => {
    const { root, downloads } = places();
    file(join(root, '1.3.0', 'out', 'main', 'server.js'), '');
    file(join(root, '1.3.0', 'install.sh'), '');
    file(join(root, '1.3.0', 'package.json'), '{"version":"1.3.0"}');
    const download = new Download({ [NAME]: 10 }, {}, false, SUMS);
    const { stage } = staging(download);
    await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads });
    expect(download.fetched.length).toBe(1);
  });

  test('[STAG0-BUS-U04] a release without the package (404) is not-found, and nothing is downloaded', async () => {
    const { root, downloads } = places();
    const download = new Download();
    const { stage, processes } = staging(download);
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        error: { code: 'not-found', message: `${URL}.sha256 não existe.` },
      }),
    );
    expect([download.fetched, processes.started]).toStrictEqual([[], []]);
    expect(existsSync(downloads)).toBe(false);
  });

  test('[STAG0-BUS-U05] a sha256 file out of the sha256sum format, or that does not answer, is download-failed', async () => {
    const { root, downloads } = places();
    const odd = new Download({}, {}, false, { [`${URL}.sha256`]: `${SHA256} ${NAME}\n` });
    expect(
      await staging(odd).stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        error: {
          code: 'download-failed',
          message: `${URL}.sha256 não é a linha do sha256sum do pacote.`,
        },
      }),
    );
    const other = new Download({}, {}, false, { [`${URL}.sha256`]: `${SHA256}  outro.tar.gz` });
    expect(
      await staging(other).stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        error: {
          code: 'download-failed',
          message: `${URL}.sha256 não é a linha do sha256sum do pacote.`,
        },
      }),
    );
    const away = new Download({}, {}, false, {
      [`${URL}.sha256`]: { code: 'download-failed', message: 'HTTP 502' },
    });
    expect(
      await staging(away).stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(ok({ ...FAILED, error: { code: 'download-failed', message: 'HTTP 502' } }));
    expect([odd.fetched, other.fetched, away.fetched]).toStrictEqual([[], [], []]);
  });

  test('[STAG0-BUS-U06] a package that does not match the sha256 is checksum-mismatch: no tar and no install.sh run', async () => {
    const { root, downloads } = places();
    const corrupt = { code: 'download-corrupt', message: 'não confere' };
    const download = new Download({ [NAME]: 10 }, { [NAME]: corrupt }, false, SUMS);
    const { stage, processes } = staging(download);
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        received: 10,
        total: 10,
        error: { code: 'checksum-mismatch', message: 'não confere' },
      }),
    );
    expect(processes.started).toStrictEqual([]);
    expect(existsSync(downloads)).toBe(false);
  });

  test('[STAG0-BUS-U07] a download cut in the middle is download-failed', async () => {
    const { root, downloads } = places();
    const cut = { code: 'download-failed', message: 'Não deu para baixar: terminated' };
    const download = new Download({ [NAME]: 10 }, { [NAME]: cut }, false, SUMS);
    const { stage } = staging(download);
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(ok({ ...FAILED, received: 10, total: 10, error: cut }));
  });

  test('[STAG0-BUS-U08] a package of another version is install-failed, and its install.sh does not run', async () => {
    const { root, downloads } = places();
    const download = new Download({ [NAME]: 10 }, {}, false, SUMS);
    const { stage, processes } = staging(download, {}, '1.2.9');
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        received: 10,
        total: 10,
        error: {
          code: 'install-failed',
          message: 'O pacote baixado é da versão 1.2.9, e não da 1.3.0.',
        },
      }),
    );
    expect(processes.started.map((started) => started.command)).toStrictEqual(['tar']);
    expect(existsSync(downloads)).toBe(false);
  });

  test('[STAG0-BUS-U09] an install.sh (or a tar) that fails is install-failed, with what it said', async () => {
    const { root, downloads } = places();
    const download = new Download({ [NAME]: 10 }, {}, false, SUMS);
    const { stage } = staging(download, {
      'install.sh': { code: 1, stdout: '', stderr: 'A versão 1.3.0 não pôde ser posta.' },
    });
    expect(
      await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        received: 10,
        total: 10,
        error: { code: 'install-failed', message: 'A versão 1.3.0 não pôde ser posta.' },
      }),
    );
    expect(existsSync(downloads)).toBe(false);
    const broken = staging(new Download({ [NAME]: 10 }, {}, false, SUMS), {
      tar: { code: 2, stdout: '', stderr: 'gzip: stdin: not in gzip format' },
    });
    expect(
      await broken.stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        received: 10,
        total: 10,
        error: { code: 'install-failed', message: 'gzip: stdin: not in gzip format' },
      }),
    );
  });

  test('[STAG0-BUS-U10] a package that does not say where its releases are cannot download', async () => {
    const { root, downloads } = places();
    const download = new Download();
    const { stage } = staging(download);
    expect(
      await stage.execute({ version: '1.3.0', root, releases: null, downloads }),
    ).toStrictEqual(
      ok({
        ...FAILED,
        error: {
          code: 'download-failed',
          message: 'O pacote deste servidor não diz de onde baixar as versões.',
        },
      }),
    );
    expect(download.reads).toStrictEqual([]);
  });

  test('[STAG0-BUS-U11] the clients hear each phase, and the progress of the download no more than once a second', async () => {
    const { root, downloads } = places();
    const download = new Download({ [NAME]: [512, 1024, 2048] }, {}, false, SUMS);
    const { stage, transport } = staging(download);
    await stage.execute({ version: '1.3.0', root, releases: RELEASES, downloads });
    const start = { version: '1.3.0', received: null, total: null, error: null };
    const done = { version: '1.3.0', received: 2048, total: 2048, error: null };
    expect(transport.published).toStrictEqual([
      { name: 'host:upgrading', data: { ...start, phase: 'downloading' } },
      { name: 'host:upgrading', data: { ...done, phase: 'verifying' } },
      { name: 'host:upgrading', data: { ...done, phase: 'installing' } },
      { name: 'host:upgrading', data: { ...done, phase: 'ready' } },
    ]);
  });
});
