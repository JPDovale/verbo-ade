import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { hostContract } from '../../../../shared/contracts/host.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock as Clock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as Download } from '../../../shared/providers/download/mocks/scripted.mock';
import { FixedMock as Lifecycle } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { ScriptedMock as Processes } from '../../../shared/providers/processes/mocks/scripted.mock';
import { RecordedMock as Transport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { UpgradeRepository } from '../repositories/upgrade.repository';
import { RunService } from '../services/run.service';
import { StageService } from '../services/stage.service';
import { UpgradeService } from '../services/upgrade.service';
import { UpgradeHandler } from './upgrade.handler';

const folders: string[] = [];

afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

/** O handler de um servidor sem interface na 1.2.3; o download fica segurado. */
function handler(): UpgradeHandler {
  const folder = mkdtempSync(join(tmpdir(), 'verbo-upgrade-'));
  folders.push(folder);
  const upgrades = new UpgradeRepository(new Transport(), new Clock());
  const run = new RunService(new Processes(), new Clock());
  const stage = new StageService(upgrades, new Download({}, {}, true), run, new FsAdapter('/'));
  const identity = {
    version: '1.2.3',
    build: 'b1',
    hostname: 'forja',
    releases: 'https://github.com/dono/verbo-ade/releases/download',
    root: join(folder, 'verbo-ade-server'),
  };
  const service = new UpgradeService(
    upgrades,
    stage,
    new Lifecycle(identity),
    new FsAdapter(join(folder, 'private')),
  );
  return new UpgradeHandler(service);
}

describe('UpgradeHandler (contract)', () => {
  test('[UPGRAD-CTR-U01] serves the upgrade operation of the host contract', () => {
    expect(handler().contract).toBe(hostContract.upgrade);
  });

  test('[UPGRAD-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    const answered = await dispatch(handler(), { version: '1.3.0-beta.1' });
    expect(answered).toStrictEqual({
      ok: true,
      value: {
        version: '1.3.0-beta.1',
        phase: 'downloading',
        received: null,
        total: null,
        error: null,
      },
    });
  });
});
