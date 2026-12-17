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
import { RunService } from '../services/run.service';
import { StageService } from '../services/stage.service';
import { UpgradeService } from '../services/upgrade.service';
import { UpgradeHandler } from './upgrade.handler';

const HEADLESS: Identity = {
  version: '1.2.3',
  build: 'b1',
  hostname: 'forja',
  releases: 'https://github.com/dono/verbo-ade/releases/download',
  root: '/inexistente/verbo-ade-server',
};

const folders: string[] = [];

afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

/** A pasta privada de mentira, apagada no fim do caso. */
function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'verbo-upgrade-'));
  folders.push(folder);
  return folder;
}

/** O handler de um servidor com a identidade dada; o download fica segurado. */
function handler(identity: Identity = HEADLESS): UpgradeHandler {
  const upgrades = new UpgradeRepository(new Transport(), new Clock());
  const run = new RunService(new Processes(), new Clock());
  const stage = new StageService(upgrades, new Download({}, {}, true), run, new FsAdapter('/'));
  const service = new UpgradeService(
    upgrades,
    stage,
    new Lifecycle(identity),
    new FsAdapter(tempFolder()),
  );
  return new UpgradeHandler(service);
}

describe('UpgradeHandler', () => {
  test('[UPGRAD-BUS-U01] asks the service for the version of the interface and answers how the sync is now', async () => {
    expect(await handler().handle({ version: '1.3.0' })).toStrictEqual(
      ok({ version: '1.3.0', phase: 'downloading', received: null, total: null, error: null }),
    );
  });

  test('[UPGRAD-BUS-U02] the refusal of the service comes back as it is', async () => {
    expect(await handler({ ...HEADLESS, root: null }).handle({ version: '1.3.0' })).toStrictEqual(
      fail({
        code: 'not-headless',
        message:
          'Este servidor não é o do pacote sem interface instalado: ele não se atualiza pela interface.',
      }),
    );
  });
});
