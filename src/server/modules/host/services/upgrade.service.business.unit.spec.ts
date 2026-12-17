import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FixedMock as Clock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as Download } from '../../../shared/providers/download/mocks/scripted.mock';
import type { Identity } from '../../../shared/providers/lifecycle/lifecycle.provider';
import { FixedMock as Lifecycle } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { ScriptedMock as Processes } from '../../../shared/providers/processes/mocks/scripted.mock';
import { RecordedMock as Transport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { UpgradeRepository } from '../repositories/upgrade.repository';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { UpgradeService } from './upgrade.service';

const RELEASES = 'https://github.com/dono/verbo-ade/releases/download';
const NAME = 'verbo-ade-server-1.3.0-linux-x64.tar.gz';
const SUMS = {
  [`${RELEASES}/v1.3.0/${NAME}.sha256`]: `${'ab'.repeat(32)}  ${NAME}\n`,
};

const folders: string[] = [];

afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'verbo-upgrade-'));
  folders.push(folder);
  return folder;
}

/** O servidor do pacote sem interface instalado, na 1.2.3. */
const HEADLESS: Identity = {
  version: '1.2.3',
  build: 'b1',
  hostname: 'forja',
  releases: RELEASES,
  root: '/inexistente/verbo-ade-server',
};

/** A sincronização com os dublês dados: o download fica segurado (a preparação não acaba). */
function upgrading(identity: Identity = HEADLESS) {
  const transport = new Transport();
  const upgrades = new UpgradeRepository(transport, new Clock());
  const download = new Download({}, {}, true, SUMS);
  const run = new RunService(new Processes(), new Clock());
  const stage = new StageService(upgrades, download, run, new FsAdapter('/'));
  const privateDir = tempFolder();
  const service = new UpgradeService(
    upgrades,
    stage,
    new Lifecycle(identity),
    new FsAdapter(privateDir),
  );
  return { service, upgrades, download, transport };
}

const STARTED = {
  version: '1.3.0',
  phase: 'downloading',
  received: null,
  total: null,
  error: null,
} as const;

describe('UpgradeService', () => {
  test('[UPGR1-BUS-U01] a server that is not the installed headless package refuses, and nothing starts', () => {
    const { service, upgrades, download } = upgrading({ ...HEADLESS, root: null });
    expect(service.execute('1.3.0')).toStrictEqual(
      fail({
        code: 'not-headless',
        message:
          'Este servidor não é o do pacote sem interface instalado: ele não se atualiza pela interface.',
      }),
    );
    expect([upgrades.state(), download.reads]).toStrictEqual([null, []]);
  });

  test('[UPGR1-BUS-U02] the version that already runs is refused', () => {
    const { service, upgrades } = upgrading();
    expect(service.execute('1.2.3')).toStrictEqual(
      fail({ code: 'already-current', message: 'O servidor já está na versão 1.2.3.' }),
    );
    expect(upgrades.state()).toBe(null);
  });

  test('[UPGR1-BUS-U03] starts the sync, answering at once, and the preparation goes on in the background', () => {
    const { service, upgrades, download, transport } = upgrading();
    expect(service.execute('1.3.0')).toStrictEqual(ok(STARTED));
    expect(upgrades.ongoing()).toBe(true);
    expect(download.reads).toStrictEqual([`${RELEASES}/v1.3.0/${NAME}.sha256`]);
    expect(transport.published).toStrictEqual([{ name: 'host:upgrading', data: STARTED }]);
  });

  test('[UPGR1-BUS-U04] asked again for the same version on its way, it joins it: the same state, no second preparation', async () => {
    const { service, download } = upgrading();
    service.execute('1.3.0');
    await Promise.resolve();
    expect(service.execute('1.3.0')).toStrictEqual(ok(STARTED));
    expect(download.reads.length).toBe(1);
  });

  test('[UPGR1-BUS-U05] another version while one is on its way is upgrade-busy', () => {
    const { service } = upgrading();
    service.execute('1.3.0');
    expect(service.execute('1.4.0')).toStrictEqual(
      fail({
        code: 'upgrade-busy',
        message: 'O servidor já está se sincronizando com a versão 1.3.0.',
      }),
    );
  });

  test('[UPGR1-BUS-U07] another version while one is ready (waiting for the restart) answers the ready one, and nothing starts', async () => {
    const { service, upgrades, download } = upgrading();
    service.execute('1.3.0');
    await Promise.resolve();
    upgrades.enter('ready');
    expect(service.execute('1.4.0')).toStrictEqual(ok({ ...STARTED, phase: 'ready' }));
    expect(download.reads.length).toBe(1);
  });

  test('[UPGR1-BUS-U06] after a failed one, the same version (or another) starts again', () => {
    const { service, upgrades, download } = upgrading();
    service.execute('1.3.0');
    upgrades.fail({ code: 'download-failed', message: 'HTTP 502' });
    expect(service.execute('1.4.0')).toStrictEqual(ok({ ...STARTED, version: '1.4.0' }));
    expect(download.reads.length).toBe(2);
  });
});
